import { OpenAPIHono } from "@hono/zod-openapi";
import { AppError, paymentPinHeader } from "@paysplit/contracts";
import { Scalar } from "@scalar/hono-api-reference";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { type RequestIdVariables, requestId } from "hono/request-id";
import { routePath } from "hono/route";
import { secureHeaders } from "hono/secure-headers";
import { logActivity } from "./activity.js";
import type { Env } from "./env.js";
import { errorCatalogueMarkdown, errorResponse, toAppError, validationHook } from "./errors.js";
import { checkLimit } from "./limits.js";
import type { Logger } from "./logger.js";
import { adminRoutes } from "./routes/admin.js";
import { clerkWebhookRoutes } from "./routes/clerk-webhook.js";
import { healthRoutes } from "./routes/health.js";
import { kycRoutes, livenessPath } from "./routes/kyc.js";
import { meRoutes } from "./routes/me.js";
import { moneyRoutes, systemRoutes } from "./routes/money.js";
import { paymentPinRoutes } from "./routes/payment-pin.js";
import { splitRoutes } from "./routes/split.js";
import { twoFactorRoutes } from "./routes/two-factor.js";
import type { Services } from "./services.js";

export type AppEnv = { Variables: RequestIdVariables & { logger: Logger } };

export type AppDeps = {
  env: Env;
  logger: Logger;
  /** Resolves when the database answers; undefined when no database is configured. */
  checkDatabase?: () => Promise<void>;
  /** Accounts, photos and storage; undefined when their keys are not configured. */
  services?: Services;
};

/** Uploads that set their own, larger body limit. */
const uploadPaths = new Set(["/v1/me/avatar", livenessPath]);

/** One entry per kind of failure per route per minute on each server, so an outage doesn't flood the log. */
const lastLogged = new Map<string, number>();
function recordFailure(services: Services, failure: AppError, route: string) {
  const action =
    failure.code === "INTERNAL_ERROR"
      ? "server_error"
      : failure.code === "SERVICE_UNAVAILABLE"
        ? "provider_down"
        : null;
  if (!action) return;
  const key = `${action} ${route}`;
  if (Date.now() - (lastLogged.get(key) ?? 0) < 60_000) return;
  lastLogged.set(key, Date.now());
  logActivity(services, {
    category: "system",
    level: action === "server_error" ? "error" : "warning",
    action,
    memberId: null,
    detail:
      action === "server_error"
        ? `Something broke while answering ${route}. The details are in the server logs.`
        : `A provider didn't answer during ${route}.`,
  });
}

export function createApp({ env, logger, checkDatabase, services }: AppDeps) {
  const app = new OpenAPIHono<AppEnv>({ defaultHook: validationHook });

  app.use(
    "*",
    requestId({
      // Accept a caller's id only if it looks sane; otherwise generate one.
      generator: () => crypto.randomUUID(),
      limitLength: 64,
    }),
  );
  app.use("*", async (c, next) => {
    c.set("logger", logger);
    const started = performance.now();
    await next();
    logger.info(
      {
        requestId: c.get("requestId"),
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        durationMs: Math.round(performance.now() - started),
      },
      "request",
    );
  });
  app.use("*", secureHeaders());
  // Answers hold personal and money details, so no browser or proxy may keep a copy.
  app.use("/v1/*", async (c, next) => {
    await next();
    if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
  });
  app.use(
    "*",
    cors({
      origin: [env.WEB_URL, env.ADMIN_URL],
      allowHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Request-Id", paymentPinHeader],
      exposeHeaders: ["X-Request-Id", "Retry-After"],
      credentials: true,
    }),
  );
  const jsonLimit = bodyLimit({
    maxSize: 100 * 1024,
    onError: (c) => errorResponse(c, new AppError("PAYLOAD_TOO_LARGE")),
  });
  app.use("*", (c, next) => (uploadPaths.has(c.req.path) ? next() : jsonLimit(c, next)));

  // The only public page that uses the database, so it is limited by address. Vercel sets this header itself, so a
  // caller can't fake it. Webhooks and the daily job are refused before any work unless they know the secret.
  app.use("/v1/ready", async (c, next) => {
    const address = c.req.header("x-real-ip");
    if (services && address) await checkLimit(services, c, address);
    await next();
  });
  app.route("/v1", healthRoutes({ version: env.APP_VERSION, checkDatabase, payoutProxy: env.PAYOUT_PROXY }));
  app.route("/v1", twoFactorRoutes(services));
  app.route("/v1", paymentPinRoutes(services));
  app.route("/v1", clerkWebhookRoutes(services, env));
  app.route("/v1", meRoutes(services));
  const onAccountError = (err: unknown) =>
    logger.error({ err }, "kyc: a step after approval failed, it is tried again on the member's next visit");
  app.route("/v1", kycRoutes(services, { onAccountError }));
  app.route("/v1", adminRoutes(services, logger, { onAccountError }));

  app.route("/v1", splitRoutes(services));
  app.route("/v1", moneyRoutes(services, logger));
  app.route("/v1", systemRoutes(services, env, logger));

  app.openAPIRegistry.registerComponent("securitySchemes", "bearer", {
    type: "http",
    scheme: "bearer",
    description: "A Clerk session token from the web or admin app (`getToken()`).",
  });

  app.doc31("/v1/openapi.json", {
    openapi: "3.1.0",
    info: {
      title: "PaySplit API",
      version: "1.0.0",
      description: [
        "Automatic salary splitting into wallets and beneficiaries.",
        "",
        "Every error uses one shape: `{ error: { code, message, status, requestId, details? } }`.",
        "All error codes:",
        "",
        errorCatalogueMarkdown(),
      ].join("\n"),
    },
    servers: [{ url: "/" }],
  });
  app.get(
    "/docs",
    Scalar({ url: "/v1/openapi.json", pageTitle: "PaySplit API", showDeveloperTools: "never" }),
  );

  app.notFound((c) => errorResponse(c, new AppError("NOT_FOUND")));
  app.onError((err, c) => {
    const failure = toAppError(err, logger, c.get("requestId") ?? "unknown");
    if (services) recordFailure(services, failure, `${c.req.method} ${routePath(c)}`);
    return errorResponse(c, failure);
  });

  return app;
}
