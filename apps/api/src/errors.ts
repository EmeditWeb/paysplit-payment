import { AppError, ERRORS, type ErrorBody } from "@paysplit/contracts";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Logger } from "./logger.js";

export function errorResponse(c: Context, err: AppError) {
  const body: ErrorBody = {
    error: {
      code: err.code,
      message: err.message,
      status: err.status,
      requestId: c.get("requestId") ?? "unknown",
      ...(err.details ? { details: err.details } : {}),
    },
  };
  return c.json(body, err.status as ContentfulStatusCode);
}

/** Turns anything thrown into the standard error shape. Unknown errors never leak details to the client. */
export function toAppError(err: unknown, logger: Logger, requestId: string): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof HTTPException) {
    if (err.status === 413) return new AppError("PAYLOAD_TOO_LARGE");
    if (err.status === 400) return new AppError("MALFORMED_REQUEST");
    if (err.status === 401) return new AppError("UNAUTHENTICATED");
    if (err.status === 403) return new AppError("FORBIDDEN");
    if (err.status === 404) return new AppError("NOT_FOUND");
  }
  logger.error({ err, requestId }, "unhandled error");
  return new AppError("INTERNAL_ERROR");
}

/** Markdown table of every error code, embedded in the OpenAPI description. */
export function errorCatalogueMarkdown(): string {
  const rows = Object.entries(ERRORS).map(([code, e]) => `| \`${code}\` | ${e.status} | ${e.message} |`);
  return ["| Code | Status | Message |", "|---|---|---|", ...rows].join("\n");
}
