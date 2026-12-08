import pino from "pino";

// Paths that must never reach the logs, wherever they appear.
const REDACT = [
  "req.headers.authorization",
  "req.headers.cookie",
  "*.password",
  "*.bvn",
  "*.nin",
  "*.accountNumber",
  "*.token",
  "*.secret",
  "*.apiKey",
];

export function createLogger(level: string) {
  return pino({ level, redact: { paths: REDACT, censor: "[redacted]" }, base: { service: "api" } });
}

export type Logger = ReturnType<typeof createLogger>;
