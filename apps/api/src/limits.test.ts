import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { loadEnv } from "./env.js";
import { createLogger } from "./logger.js";
import { fakeServices } from "./test-fakes.js";

const env = loadEnv({ LOG_LEVEL: "silent", NODE_ENV: "test" });
let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;
const call = (method: string, path: string, token = "good") =>
  app.request(`/v1${path}`, { method, headers: { Authorization: `Bearer ${token}` } });
const used = (name: string, times: number) => fake.counts.set(`${name}:user_1`, times);

beforeEach(() => {
  fake = fakeServices();
  app = createApp({ env, logger: createLogger("silent"), services: fake.services });
});

describe("limits on repeated requests", () => {
  it("refuses the request after the last allowed one and says how long to wait", async () => {
    used("change", 59);
    expect((await call("DELETE", "/me/avatar")).status).toBe(204);
    const res = await call("DELETE", "/me/avatar");
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(await res.json()).toMatchObject({
      error: { code: "RATE_LIMITED", message: "Too many tries. Please wait a minute and try again." },
    });
  });

  it("counts each person on their own", async () => {
    used("change", 60);
    expect((await call("DELETE", "/me/avatar", "other")).status).toBe(204);
  });

  it.each([
    ["POST", "/beneficiaries/resolve", "account-name", 30],
    ["POST", "/beneficiaries", "account-name", 30],
    ["PUT", "/beneficiaries/1", "account-name", 30],
    ["POST", "/test-salaries", "test-salary", 5],
    ["POST", "/admin/members/user_2/test-salaries", "test-salary", 5],
    ["POST", "/kyc/identity", "identity", 5],
    ["POST", "/kyc/liveness", "face-check", 10],
    ["POST", "/kyc/liveness/challenge", "face-check", 10],
    ["POST", "/two-factor/verify", "two-factor", 10],
    ["POST", "/two-factor/confirm", "two-factor", 10],
    ["POST", "/two-factor/turn-off", "two-factor", 10],
    ["POST", "/two-factor/backup-codes", "two-factor", 10],
    ["PUT", "/me/avatar", "photo", 10],
    ["GET", "/statements", "pdf", 20],
    ["GET", "/transactions/1/receipt", "pdf", 20],
    ["GET", "/card/number", "card-number", 10],
    ["POST", "/split-runs", "change", 60],
    ["GET", "/me", "read", 300],
    ["GET", "/admin/members", "read", 300],
  ])("%s %s has its own limit", async (method, path, name, max) => {
    used(name, max);
    expect((await call(method, path)).status).toBe(429);
  });

  it("limits the public status page by address", async () => {
    const ready = (ip: string) => app.request("/v1/ready", { headers: { "x-real-ip": ip } });
    fake.counts.set("read:203.0.113.5", 300);
    expect((await ready("203.0.113.5")).status).toBe(429);
    expect((await ready("203.0.113.6")).status).not.toBe(429);
  });

  it("a wrong token is refused before anything is counted", async () => {
    expect((await call("POST", "/beneficiaries/resolve", "forged")).status).toBe(401);
    expect(fake.counts.size).toBe(0);
  });
});

it("tells browsers never to keep a copy of an answer", async () => {
  expect((await call("GET", "/me")).headers.get("Cache-Control")).toBe("no-store");
});
