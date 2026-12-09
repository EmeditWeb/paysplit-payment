import { z } from "zod";

// Keys for later milestones are optional here and become required when their feature lands.
const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  PORT: z.coerce.number().int().default(4000),
  WEB_URL: z.url().default("http://localhost:3000"),
  ADMIN_URL: z.url().default("http://localhost:3001"),
  DATABASE_URL: z.string().min(1).optional(),
  CLERK_SECRET_KEY: z.string().min(1).optional(),
  BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
  DOJAH_APP_ID: z.string().min(1).optional(),
  DOJAH_SECRET_KEY: z.string().min(1).optional(),
  /** https://sandbox.dojah.io for test numbers, https://api.dojah.io for real people. */
  DOJAH_BASE_URL: z.url().default("https://sandbox.dojah.io"),
  /** 32 random bytes, base64. Encrypts BVN and NIN numbers at rest. */
  KYC_ENCRYPTION_KEY: z.string().min(1).optional(),
  /** Without it, salary accounts come from the simulated provider (labelled as simulated). */
  FLUTTERWAVE_SECRET_KEY: z.string().min(1).optional(),
  APP_VERSION: z.string().default(process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "dev"),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    // Names only, never values.
    const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid environment variables: ${names}`);
  }
  return parsed.data;
}
