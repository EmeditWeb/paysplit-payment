import { z } from "zod";

/**
 * The single list of every error the API can return.
 * Each code is stable (clients may branch on it), has one HTTP status, and a message that is safe to show a user.
 * Add new codes here; never return an error code that isn't in this list.
 */
export const ERRORS = {
  VALIDATION_FAILED: { status: 400, message: "Some fields need attention." },
  MALFORMED_REQUEST: { status: 400, message: "The request could not be read." },
  UNAUTHENTICATED: { status: 401, message: "Please sign in to continue." },
  FORBIDDEN: { status: 403, message: "You don't have permission to do that." },
  TWO_FACTOR_REQUIRED: { status: 403, message: "Enter your authenticator code to continue." },
  CONFIRM_IDENTITY: { status: 403, message: "Enter your password again to continue." },
  PAYMENT_PIN_NOT_SET: { status: 403, message: "Set up a payment PIN to continue." },
  PAYMENT_PIN_REQUIRED: { status: 403, message: "Enter your payment PIN to continue." },
  PAYMENT_PIN_WRONG: { status: 403, message: "That PIN isn't right." },
  PAYMENT_PIN_LOCKED: { status: 423, message: "Too many wrong PINs. Try again in 30 minutes." },
  NOT_FOUND: { status: 404, message: "We couldn't find what you were looking for." },
  CONFLICT: { status: 409, message: "That can't be done right now." },
  PAYLOAD_TOO_LARGE: { status: 413, message: "The request is too large." },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, message: "That file type isn't supported." },
  RATE_LIMITED: { status: 429, message: "Too many requests. Please wait a moment and try again." },
  INTERNAL_ERROR: { status: 500, message: "Something went wrong on our side. Please try again." },
  SERVICE_UNAVAILABLE: {
    status: 503,
    message: "The service is temporarily unavailable. Please try again shortly.",
  },
} as const satisfies Record<string, { status: number; message: string }>;

export type ErrorCode = keyof typeof ERRORS;
export const errorCodes = Object.keys(ERRORS) as [ErrorCode, ...ErrorCode[]];

export const ErrorBody = z.object({
  error: z.object({
    code: z.enum(errorCodes),
    message: z.string(),
    status: z.number().int(),
    requestId: z.string(),
    details: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBody>;

/** Throw this anywhere in the API; the error handler turns it into the standard error body. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: { field: string; message: string }[] | undefined;

  constructor(
    code: ErrorCode,
    options: { message?: string; details?: { field: string; message: string }[] } = {},
  ) {
    super(options.message ?? ERRORS[code].message);
    this.name = "AppError";
    this.code = code;
    this.status = ERRORS[code].status;
    this.details = options.details;
  }
}
