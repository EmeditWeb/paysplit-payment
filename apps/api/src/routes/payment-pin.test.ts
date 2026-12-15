import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../env.js";
import { createLogger } from "../logger.js";
import { fakeServices } from "../test-fakes.js";

let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;
const env = loadEnv({ LOG_LEVEL: "silent", NODE_ENV: "test" });
const auth = { Authorization: "Bearer good", "Content-Type": "application/json" };
const choose = (pin: unknown) =>
  app.request("/v1/payment-pin", { method: "PUT", headers: auth, body: JSON.stringify({ pin }) });
const state = async () => (await app.request("/v1/payment-pin", { headers: auth })).json();

beforeEach(() => {
  fake = fakeServices();
  app = createApp({ env, logger: createLogger("silent"), services: fake.services });
});

describe("setting the payment PIN", () => {
  it("saves a PIN after a recent password, keeping only a hash", async () => {
    expect(await state()).toEqual({ set: false, lockedUntil: null });
    expect((await choose("2580")).status).toBe(204);
    expect(await state()).toEqual({ set: true, lockedUntil: null });
    expect(fake.pins.get("user_1")?.pinHash).not.toContain("2580");
    await fake.settle();
    expect(fake.emails.sent.map((e) => e.subject)).toEqual(["Your payment PIN is set"]);
  });

  it("needs the password again if it was given more than ten minutes ago", async () => {
    fake.control.passwordMinutesAgo = 11;
    const res = await choose("2580");
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("CONFIRM_IDENTITY");
    expect(fake.pins.size).toBe(0);
  });

  it("asks for the password again to replace a PIN unless it was given in the last 2 minutes", async () => {
    await choose("2580");
    fake.control.passwordMinutesAgo = 5;
    expect((await (await choose("9146")).json()).error.code).toBe("CONFIRM_IDENTITY");
    fake.control.passwordMinutesAgo = 1;
    expect((await choose("9146")).status).toBe(204);
  });

  it.each(["123", "12345", "abcd", "0000", "1111", "1234", "4321", null])("refuses %j", async (pin) => {
    expect((await choose(pin)).status).toBe(400);
  });

  it("replaces a forgotten PIN and lifts a lock", async () => {
    await choose("2580");
    const row = fake.pins.get("user_1");
    if (row) fake.pins.set("user_1", { ...row, failedTries: 0, lockedUntil: new Date(Date.now() + 60_000) });
    expect((await state()).lockedUntil).not.toBeNull();
    expect((await choose("9146")).status).toBe(204);
    expect(await state()).toEqual({ set: true, lockedUntil: null });
  });
});
