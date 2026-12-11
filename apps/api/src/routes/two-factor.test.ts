import type { BackupCodes, TwoFactorSetup, TwoFactorState } from "@paysplit/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../env.js";
import { createLogger } from "../logger.js";
import { fakeServices } from "../test-fakes.js";
import { codeAt, stepAt } from "../totp.js";

const env = loadEnv({ LOG_LEVEL: "silent", NODE_ENV: "test" });
let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;
const call = (method: string, path: string, body?: unknown, token = "good") =>
  app.request(`/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const json = async <T>(res: Response | Promise<Response>, status = 200) => {
  const r = await res;
  const body = await r.json();
  expect(r.status, JSON.stringify(body)).toBe(status);
  return body as T;
};
const code = (key: string, ahead = 0) => codeAt(key, stepAt(new Date()) + ahead);
const totp = (key: string, ahead = 0) => ({ method: "totp", code: code(key, ahead) });

/** Turns it on for user_1 and gives the key and backup codes. The first code used is the previous step's. */
async function turnOn() {
  const { setupKey } = await json<TwoFactorSetup>(call("POST", "/two-factor/setup"));
  const key = setupKey.replaceAll(" ", "");
  const { codes } = await json<BackupCodes>(call("POST", "/two-factor/confirm", { code: code(key, -1) }));
  return { key, codes };
}

beforeEach(() => {
  fake = fakeServices();
  app = createApp({ env, logger: createLogger("silent"), services: fake.services });
});

describe("turning it on", () => {
  it("does nothing until a code from the app is confirmed", async () => {
    const { setupKey, uri } = await json<TwoFactorSetup>(call("POST", "/two-factor/setup"));
    expect(uri).toContain(setupKey.replaceAll(" ", ""));
    expect(await json<TwoFactorState>(call("GET", "/two-factor"))).toEqual({ enabled: false, passed: true });
    expect((await call("GET", "/me", undefined, "good-phone")).status).toBe(200);
    expect((await call("POST", "/two-factor/confirm", { code: "000000" })).status).toBe(400);
    expect((await call("POST", "/two-factor/confirm", { code: "12" })).status).toBe(400);
  });

  it("gives backup codes once, and keeps only encrypted or hashed values", async () => {
    const { key, codes } = await turnOn();
    expect(codes).toHaveLength(8);
    const row = await fake.services.twoFactor.find("user_1");
    expect(row?.secretEncrypted).not.toContain(key);
    expect((await call("POST", "/two-factor/setup")).status).toBe(409);
    expect((await call("POST", "/two-factor/confirm", { code: code(key) })).status).toBe(409);
    expect(fake.money.notifications.map((n) => n.title)).toEqual(["Two-factor authentication is on"]);
  });

  it.each([null, 11])("needs a password given in the last ten minutes, not %s", async (minutes) => {
    fake.control.passwordMinutesAgo = minutes;
    const body = await json<{ error: { code: string } }>(call("POST", "/two-factor/setup"), 403);
    expect(body.error.code).toBe("CONFIRM_IDENTITY");
  });
});

describe("signing in", () => {
  it("refuses every other endpoint, staff ones too, until this sign-in gives a code", async () => {
    fake.control.role = "admin";
    const { key } = await turnOn();
    // The device that turned it on carries on. A new sign-in has to give a code.
    expect((await call("GET", "/me")).status).toBe(200);
    const paths = ["/me", "/kyc", "/setup", "/wallets", "/money/summary", "/realtime", "/admin/members"];
    for (const path of paths) {
      const body = await json<{ error: { code: string } }>(call("GET", path, undefined, "good-phone"), 403);
      expect(body.error.code).toBe("TWO_FACTOR_REQUIRED");
    }
    for (const path of ["setup", "confirm", "backup-codes", "turn-off"])
      expect((await call("POST", `/two-factor/${path}`, totp(key), "good-phone")).status).toBe(403);
    expect(await json(call("GET", "/two-factor", undefined, "good-phone"))).toEqual({
      enabled: true,
      passed: false,
    });

    expect((await call("POST", "/two-factor/verify", totp(key), "good-phone")).status).toBe(204);
    for (const path of paths) expect((await call("GET", path, undefined, "good-phone")).status).toBe(200);
    // Only that sign-in, and only that member.
    expect((await call("GET", "/me", undefined, "good-laptop")).status).toBe(403);
    expect((await call("GET", "/me", undefined, "other")).status).toBe(200);
  });

  it("takes each code once", async () => {
    const { key } = await turnOn();
    const used = totp(key);
    expect((await call("POST", "/two-factor/verify", used, "good-phone")).status).toBe(204);
    expect((await call("POST", "/two-factor/verify", used, "good-laptop")).status).toBe(400);
    expect((await call("GET", "/me", undefined, "good-laptop")).status).toBe(403);
  });

  it("takes each backup code once, however it is typed, and tells the member", async () => {
    const { codes } = await turnOn();
    const backup = { method: "backup_code", code: codes[0]?.toLowerCase().replace("-", " ") };
    expect((await call("POST", "/two-factor/verify", backup, "good-phone")).status).toBe(204);
    expect((await call("POST", "/two-factor/verify", backup, "good-laptop")).status).toBe(400);
    expect(fake.money.notifications.map((n) => n.title)).toContain("A backup code was used");
  });

  it("stops guessing after ten tries, even with the right code", async () => {
    const { key } = await turnOn();
    fake.counts.clear();
    for (let i = 0; i < 10; i++)
      expect(
        (await call("POST", "/two-factor/verify", { method: "totp", code: "000000" }, "good-x")).status,
      ).toBe(400);
    expect((await call("POST", "/two-factor/verify", totp(key), "good-y")).status).toBe(429);
  });

  it("never accepts one member's codes for another", async () => {
    const { key, codes } = await turnOn();
    for (const sent of [totp(key), { method: "backup_code", code: codes[0] }])
      expect((await call("POST", "/two-factor/verify", sent, "other")).status).toBe(409);
  });
});

describe("changing it", () => {
  it("needs a code to make new backup codes, and the old ones stop working", async () => {
    const { key, codes } = await turnOn();
    expect((await call("POST", "/two-factor/backup-codes", { method: "totp", code: "000000" })).status).toBe(
      400,
    );
    const fresh = await json<BackupCodes>(call("POST", "/two-factor/backup-codes", totp(key)));
    const verify = (backup: string | undefined, token: string) =>
      call("POST", "/two-factor/verify", { method: "backup_code", code: backup }, token);
    expect((await verify(codes[0], "good-phone")).status).toBe(400);
    expect((await verify(fresh.codes[0], "good-phone")).status).toBe(204);
  });

  it("needs a code to turn off, and then no sign-in is asked again", async () => {
    const { codes } = await turnOn();
    expect((await call("POST", "/two-factor/turn-off")).status).toBe(400);
    const backup = { method: "backup_code", code: codes[1] };
    expect((await call("POST", "/two-factor/turn-off", backup)).status).toBe(204);
    expect((await call("GET", "/me", undefined, "good-phone")).status).toBe(200);
    expect((await call("POST", "/two-factor/turn-off", backup)).status).toBe(409);
  });
});
