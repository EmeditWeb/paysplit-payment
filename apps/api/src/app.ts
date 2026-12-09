import { OpenAPIHono } from "@hono/zod-openapi";
import { AppError } from "@paysplit/contracts";
import { Scalar } from "@scalar/hono-api-reference";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { type RequestIdVariables, requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import type { Env } from "./env.js";
import { errorCatalogueMarkdown, errorResponse, toAppError } from "./errors.js";
import type { Logger } from "./logger.js";
import { healthRoutes } from "./routes/health.js";
import { kycRoutes, livenessPath } from "./routes/kyc.js";
import { meRoutes } from "./routes/me.js";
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

export function createApp({ env, logger, checkDatabase, services }: AppDeps) {
  const app = new OpenAPIHono<AppEnv>({
    // Request validation failures use the standard error shape and list every bad field.
    defaultHook: (result, c) => {
      if (!result.success) {
        const details = result.error.issues.map((i) => ({
          field: i.path.join(".") || "(root)",
          message: i.message,
        }));
        return errorResponse(c, new AppError("VALIDATION_FAILED", { details }));
      }
    },
  });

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
  app.use(
    "*",
    cors({
      origin: [env.WEB_URL, env.ADMIN_URL],
      allowHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Request-Id"],
      exposeHeaders: ["X-Request-Id", "Retry-After"],
      credentials: true,
    }),
  );
  const jsonLimit = bodyLimit({
    maxSize: 100 * 1024,
    onError: (c) => errorResponse(c, new AppError("PAYLOAD_TOO_LARGE")),
  });
  app.use("*", (c, next) => (uploadPaths.has(c.req.path) ? next() : jsonLimit(c, next)));

  app.route("/v1", healthRoutes({ version: env.APP_VERSION, checkDatabase }));
  app.route("/v1", meRoutes(services));
  app.route(
    "/v1",
    kycRoutes(services, {
      onAccountError: (err) => logger.error({ err }, "kyc: salary account creation failed, member can retry"),
    }),
  );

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
  app.onError((err, c) => errorResponse(c, toAppError(err, logger, c.get("requestId") ?? "unknown")));

  return app;
}
