import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../env.js";
import { createLogger } from "../logger.js";
import { fakeServices } from "../test-fakes.js";
import { codeAt, stepAt } from "../totp.js";

const env = loadEnv({
  LOG_LEVEL: "silent",
  NODE_ENV: "test",
  FLUTTERWAVE_WEBHOOK_HASH: "flutterwave-test-fixture-only",
  CLERK_WEBHOOK_SIGNING_SECRET: `whsec_${Buffer.alloc(32, 1).toString("base64")}`,
});
const fixtureId = "123e4567-e89b-42d3-a456-426614174000";
const money = { amountMinor: 500_000, currency: "NGN" };
let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  fake = fakeServices();
  app = createApp({ env, logger: createLogger("silent"), services: fake.services });
});

function call(
  method: string,
  path: string,
  opts: {
    token?: string | null;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
) {
  const headers = new Headers(opts.headers);
  if (opts.token !== null) headers.set("Authorization", `Bearer ${opts.token ?? "good"}`);
  if (opts.body !== undefined) headers.set("Content-Type", "application/json");
  return app.request(`/v1${path}`, { method, headers, body: JSON.stringify(opts.body) });
}

async function verified(id: string) {
  const member = await fake.services.getMember(id);
  if (!member) throw new Error("Missing fixture member");
  const row = await fake.services.accounts.ensure(member);
  fake.members.set(id, { ...row, kycStatus: "approved" });
  fake.onboarding.set(id, "verified");
}

const staffRoutes = [
  { method: "GET", path: "/admin/summary" },
  { method: "GET", path: "/admin/members" },
  { method: "GET", path: "/admin/members/user_2" },
  { method: "GET", path: "/admin/salaries" },
  { method: "GET", path: "/admin/audit-log" },
  { method: "GET", path: "/admin/notifications" },
  { method: "GET", path: "/admin/realtime" },
  { method: "POST", path: `/admin/notifications/${fixtureId}/read` },
  { method: "POST", path: "/admin/notifications/read-all" },
  { method: "POST", path: "/admin/members/user_2/kyc-decision", body: { decision: "approve" } },
  { method: "POST", path: "/admin/members/user_2/test-salaries", body: { money } },
];

describe("staff access", () => {
  it.each(staffRoutes)("denies members $method $path", async ({ method, path, body }) => {
    expect((await call(method, path, { body })).status).toBe(403);
  });

  it.each(staffRoutes.filter(({ body }) => body !== undefined))(
    "denies support $method $path",
    async ({ method, path, body }) => {
      fake.control.role = "support";
      expect((await call(method, path, { body })).status).toBe(403);
      expect(fake.audit).toHaveLength(0);
    },
  );
});

describe("member input and data scope", () => {
  it("updates the signed-in member and persists only the username", async () => {
    const read = async (token: string) => {
      const response = await call("GET", "/me", { token });
      expect(response.status).toBe(200);
      return response.json();
    };
    const otherBefore = await read("other");
    const result = await call("PUT", "/me/username", {
      body: { username: "ada_review", role: "admin", memberId: "user_1", status: "approved", balance: 1000 },
    });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ username: "ada_review" });
    expect(await read("good")).toMatchObject({ id: "user_1", role: "customer", username: "ada_review" });
    expect(await read("other")).toEqual(otherBefore);
    const saved = fake.members.get("user_1");
    expect(saved?.kycStatus).not.toBe("approved");
    for (const field of ["role", "memberId", "status", "balance"]) expect(saved).not.toHaveProperty(field);
  });

  it.each([
    { label: "10,000 characters", username: "a".repeat(10_000) },
    { label: "Cyrillic lookalike", username: "\u0430da" },
    { label: "full-width lookalike", username: "\uff41da" },
    { label: "zero-width character", username: "ad\u200ba" },
    {
      label: "nested object",
      username: Array.from({ length: 64 }).reduce<string | object>((value) => ({ value }), "ada"),
    },
  ])("refuses a username with $label", async ({ username }) => {
    expect((await call("PUT", "/me/username", { body: { username } })).status).toBe(400);
    expect(fake.members.get("user_1")?.username ?? null).toBeNull();
  });

  it.each([
    { path: "/transactions", store: "transactions", status: 200 },
    { path: `/transactions/${fixtureId}`, store: "transactions", status: 404 },
    { path: `/transactions/${fixtureId}/receipt`, store: "transactions", status: 404 },
    { path: "/statements?from=2026-12-01&to=2026-12-10", store: "statement", status: 200 },
    { path: "/notifications", store: "notifications", status: 200 },
  ] as const)("uses the session member for GET $path", async ({ path, store, status }) => {
    await verified("user_1");
    await verified("user_2");
    const lookup = vi.spyOn(fake.services.money, store);
    expect((await call("GET", path)).status).toBe(status);
    expect(lookup.mock.calls.map(([id]) => id)).toEqual(["user_1"]);
    lookup.mockClear();
    expect((await call("GET", path, { token: "other" })).status).toBe(status);
    expect(lookup.mock.calls.map(([id]) => id)).toEqual(["user_2"]);
  });
});

describe("money amounts", () => {
  it.each([
    { label: "negative", amountMinor: -1 },
    { label: "zero", amountMinor: 0 },
    { label: "fractional kobo", amountMinor: 1.5 },
    { label: "unsafe integer", amountMinor: Number.MAX_SAFE_INTEGER + 1 },
    { label: "numeric string", amountMinor: "100" },
    { label: "null", amountMinor: null },
  ])("refuses $label amounts for transfers and wallet moves before the store", async ({ amountMinor }) => {
    await verified("user_1");
    await fake.setPin("user_1", "2580");
    const send = vi.spyOn(fake.services.money, "sendToMember");
    const move = vi.spyOn(fake.services.money, "moveToSalary");
    const opts = { headers: { "X-Payment-Pin": "2580" } };
    const invalidMoney = { currency: "NGN", amountMinor };
    for (const [path, destination] of [
      ["/transfers", { to: "bola" }],
      ["/wallet-moves", { walletId: fixtureId }],
    ] as const) {
      const res = await call("POST", path, {
        ...opts,
        body: { ...destination, money: invalidMoney, key: fixtureId },
      });
      expect(res.status).toBe(400);
    }
    expect(send).not.toHaveBeenCalled();
    expect(move).not.toHaveBeenCalled();
  });
});

describe("payment PIN", () => {
  it.each([
    { path: "/split-runs", body: undefined },
    { path: "/wallet-moves", body: { walletId: fixtureId, money, key: fixtureId } },
    { path: "/transfers", body: { to: "bola", money, key: fixtureId } },
  ])("requires the correct PIN for POST $path", async ({ path, body }) => {
    await verified("user_1");
    await fake.setPin("user_1", "2580");
    const missing = await call("POST", path, { body });
    expect(missing.status).toBe(403);
    expect(await missing.json()).toMatchObject({ error: { code: "PAYMENT_PIN_REQUIRED" } });
    const wrong = await call("POST", path, { body, headers: { "X-Payment-Pin": "1357" } });
    expect(wrong.status).toBe(403);
    expect(await wrong.json()).toMatchObject({ error: { code: "PAYMENT_PIN_WRONG" } });
  });

  it.each([false, true])(
    "locks only the account for 30 minutes after five wrong PINs (concurrent=%s)",
    async (concurrent) => {
      await verified("user_1");
      await verified("user_2");
      await fake.setPin("user_1", "2580");
      await fake.setPin("user_2", "9146");
      const attempt = () => call("POST", "/split-runs", { headers: { "X-Payment-Pin": "1357" } });
      const before = Date.now();
      const responses = [];
      if (concurrent) responses.push(...(await Promise.all(Array.from({ length: 5 }, attempt))));
      else for (let index = 0; index < 5; index++) responses.push(await attempt());
      expect(responses.map(({ status }) => status).sort()).toEqual([403, 403, 403, 403, 423]);
      const until = fake.pins.get("user_1")?.lockedUntil?.getTime() ?? 0;
      expect(until).toBeGreaterThanOrEqual(before + 30 * 60_000);
      expect(until).toBeLessThanOrEqual(Date.now() + 30 * 60_000);
      expect(
        (
          await call("POST", "/split-runs", {
            token: "good-phone",
            headers: { "X-Payment-Pin": "2580" },
          })
        ).status,
      ).toBe(423);
      const other = await call("GET", "/payment-pin", { token: "other" });
      expect(other.status).toBe(200);
      expect(await other.json()).toEqual({ set: true, lockedUntil: null });
    },
  );
});

describe("rate-limit responses", () => {
  it.each([
    { path: "/me", method: "GET", bucket: "read", count: 300, delay: "60" },
    { path: "/payment-pin", method: "PUT", bucket: "payment-pin", count: 10, delay: "3600" },
    { path: "/two-factor/verify", method: "POST", bucket: "two-factor", count: 10, delay: "900" },
  ])("returns 429 and Retry-After for $method $path", async ({ path, method, bucket, count, delay }) => {
    fake.counts.set(`${bucket}:user_1`, count);
    const response = await call(method, path, { token: "good-phone" });
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe(delay);
    expect(await response.json()).toMatchObject({ error: { code: "RATE_LIMITED" } });
  });

  it("keeps the two-factor limit with the account across sessions and address headers", async () => {
    const setup = await call("POST", "/two-factor/setup", { token: "other" });
    expect(setup.status).toBe(200);
    const key = (await setup.json()).setupKey.replaceAll(" ", "");
    const now = new Date();
    const confirm = await call("POST", "/two-factor/confirm", {
      token: "other",
      body: { code: codeAt(key, stepAt(now)) },
    });
    expect(confirm.status).toBe(200);
    const { codes } = await confirm.json();

    fake.counts.set("two-factor:user_1", 10);
    for (const [token, address] of [
      ["good-phone", "192.0.2.10"],
      ["good-laptop", "192.0.2.20"],
    ] as const) {
      const result = await call("POST", "/two-factor/verify", {
        token,
        headers: { "x-real-ip": address, "x-forwarded-for": address },
      });
      expect(result.status).toBe(429);
      expect(result.headers.get("Retry-After")).toBe("900");
    }

    const other = await call("POST", "/two-factor/verify", {
      token: "other-phone",
      headers: { "x-real-ip": "192.0.2.10", "x-forwarded-for": "192.0.2.10" },
      body: { method: "backup_code", code: codes[0] },
    });
    expect(other.status).toBe(204);
  });
});

describe("webhook authentication", () => {
  it.each([
    { path: "/webhooks/flutterwave", signed: false },
    { path: "/webhooks/flutterwave", signed: true },
    { path: "/webhooks/clerk", signed: false },
    { path: "/webhooks/clerk", signed: true },
  ])(
    "rejects unauthenticated POST $path with invalid signature present=$signed",
    async ({ path, signed }) => {
      const badHeaders: Record<string, string> = path.endsWith("clerk")
        ? {
            "svix-id": "msg_test",
            "svix-timestamp": String(Math.floor(Date.now() / 1000)),
            "svix-signature": "v1,AAAA",
          }
        : { "verif-hash": "invalid-test-signature" };
      const response = await call("POST", path, {
        token: null,
        body: {},
        headers: signed ? badHeaders : undefined,
      });
      expect(response.status).toBe(401);
      expect(fake.calls.getMember).toBe(0);
      expect(fake.money.salaries).toHaveLength(0);
    },
  );
});
