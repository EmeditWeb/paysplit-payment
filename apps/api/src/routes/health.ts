import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { ErrorBody, Health, Readiness } from "@paysplit/contracts";
import type { AppEnv } from "../app.js";
import { isProxyAddress } from "../providers/fixed-address.js";

type Check = () => Promise<void>;

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  tags: ["System"],
  summary: "Liveness: the API process is up",
  responses: {
    200: { description: "The API is running", content: { "application/json": { schema: Health } } },
  },
});

const readyRoute = createRoute({
  method: "get",
  path: "/ready",
  tags: ["System"],
  summary: "Readiness: the API can reach everything it depends on",
  responses: {
    200: { description: "Ready to serve traffic", content: { "application/json": { schema: Readiness } } },
    503: {
      description: "A dependency is missing or failing",
      content: { "application/json": { schema: Readiness } },
    },
    500: { description: "Unexpected error", content: { "application/json": { schema: ErrorBody } } },
  },
});

export function healthRoutes(opts: {
  version: string;
  checkDatabase: Check | undefined;
  payoutProxy: string | undefined;
}) {
  const payoutAddress = !opts.payoutProxy
    ? ("not_configured" as const)
    : isProxyAddress(opts.payoutProxy)
      ? ("ok" as const)
      : ("wrong" as const);
  return new OpenAPIHono<AppEnv>()
    .openapi(healthRoute, (c) =>
      c.json({ status: "ok" as const, version: opts.version, time: new Date().toISOString() }, 200),
    )
    .openapi(readyRoute, async (c) => {
      let database: "ok" | "failing" | "not_configured" = "not_configured";
      if (opts.checkDatabase) {
        database = await opts
          .checkDatabase()
          .then(() => "ok" as const)
          .catch((err: unknown) => {
            c.get("logger").warn({ err, requestId: c.get("requestId") }, "readiness: database check failed");
            return "failing" as const;
          });
      }
      const checks = { database };
      const ready = Object.values(checks).every((v) => v === "ok");
      return c.json(
        { status: ready ? ("ready" as const) : ("not_ready" as const), checks, payoutAddress },
        ready ? 200 : 503,
      );
    });
}
