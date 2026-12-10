import { ErrorBody, errorCodes } from "@paysplit/contracts";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { loadEnv } from "./env.js";
import { createLogger } from "./logger.js";

const env = loadEnv({ LOG_LEVEL: "silent", NODE_ENV: "test" });
const logger = createLogger("silent");
const build = (checkDatabase?: () => Promise<void>) =>
  createApp({ env, logger, ...(checkDatabase ? { checkDatabase } : {}) });

describe("GET /v1/health", () => {
  it("returns ok with a version and a request id header", async () => {
    const res = await build().request("/v1/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ status: "ok", version: expect.any(String) });
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });

  it("echoes a caller supplied request id", async () => {
    const res = await build().request("/v1/health", { headers: { "X-Request-Id": "abc-123" } });
    expect(res.headers.get("x-request-id")).toBe("abc-123");
  });
});

describe("GET /v1/ready", () => {
  it("is not ready when no database is configured", async () => {
    const res = await build().request("/v1/ready");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      status: "not_ready",
      checks: { database: "not_configured" },
      payoutAddress: "not_configured",
    });
  });

  it("is ready when the database answers", async () => {
    const res = await build(async () => {}).request("/v1/ready");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: "ready",
      checks: { database: "ok" },
      payoutAddress: "not_configured",
    });
  });

  it("says when the payout address is wrong, without showing it, and stays ready", async () => {
    const withProxy = createApp({
      env: { ...env, PAYOUT_PROXY: 'http://user:hunter2@203.0.113.7:6540/" extra' },
      logger,
      checkDatabase: async () => {},
    });
    const res = await withProxy.request("/v1/ready");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: "ready",
      checks: { database: "ok" },
      payoutAddress: "wrong",
    });
  });

  it("is not ready when the database check fails", async () => {
    const res = await build(async () => {
      throw new Error("connection refused");
    }).request("/v1/ready");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      status: "not_ready",
      checks: { database: "failing" },
      payoutAddress: "not_configured",
    });
  });
});

describe("errors", () => {
  it("returns the standard 404 body for unknown routes, with the same request id as the header", async () => {
    const res = await build().request("/v1/nope");
    expect(res.status).toBe(404);
    const body = ErrorBody.parse(await res.json());
    expect(body.error.code).toBe("NOT_FOUND");
    expect(body.error.requestId).toBe(res.headers.get("x-request-id"));
  });

  it("hides internal error details from the client", async () => {
    const app = build();
    app.get("/boom", () => {
      throw new Error("db password is hunter2");
    });
    const res = await app.request("/boom");
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("hunter2");
    expect(ErrorBody.parse(JSON.parse(text)).error.code).toBe("INTERNAL_ERROR");
  });

  it("rejects oversized bodies with PAYLOAD_TOO_LARGE", async () => {
    const app = build();
    app.post("/echo", (c) => c.text("ok"));
    const res = await app.request("/echo", { method: "POST", body: "x".repeat(200 * 1024) });
    expect(res.status).toBe(413);
    expect(ErrorBody.parse(await res.json()).error.code).toBe("PAYLOAD_TOO_LARGE");
  });
});

describe("CORS", () => {
  it("allows the web app origin", async () => {
    const res = await build().request("/v1/health", { headers: { Origin: env.WEB_URL } });
    expect(res.headers.get("access-control-allow-origin")).toBe(env.WEB_URL);
  });

  it("does not allow other origins", async () => {
    const res = await build().request("/v1/health", { headers: { Origin: "https://evil.example" } });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("OpenAPI", () => {
  it("documents the system routes and lists every error code", async () => {
    const res = await build().request("/v1/openapi.json");
    expect(res.status).toBe(200);
    const doc = (await res.json()) as { paths: Record<string, unknown>; info: { description: string } };
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(["/v1/health", "/v1/ready"]));
    for (const code of errorCodes) expect(doc.info.description).toContain(code);
  });
});
