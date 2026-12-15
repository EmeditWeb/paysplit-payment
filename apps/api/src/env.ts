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
  /** Face++: reads faces and expressions in face check frames. */
  FACEPP_API_KEY: z.string().min(1).optional(),
  FACEPP_API_SECRET: z.string().min(1).optional(),
  /** Without it, salary accounts come from the simulated provider (labelled as simulated). */
  FLUTTERWAVE_SECRET_KEY: z.string().min(1).optional(),
  /** Only for looking up the name on a bank account, which Paystack does for real accounts even in test mode. */
  PAYSTACK_SECRET_KEY: z.string().startsWith("sk_").optional(),
  /** The secret hash set on the webhook page in Flutterwave. Without it every webhook is refused. */
  FLUTTERWAVE_WEBHOOK_HASH: z.string().min(16).optional(),
  /** A proxy with a fixed address, for payouts only. Without it they leave from wherever the API runs. Checked when a payout is sent, so a mistake here stops payouts and nothing else. */
  PAYOUT_PROXY: z
    .string()
    .trim()
    // Proxy sites also hand these out as address:port:user:password.
    .transform((s) => s.replace(/^([\w.-]+):(\d+):([^:@/]+):([^:@/]+)$/, "http://$3:$4@$1:$2"))
    .optional(),
  /** Without it, open pages don't hear about changes until they are reloaded. */
  ABLY_API_KEY: z.string().includes(":").optional(),
  /** The signing secret from Clerk's webhook page. Without it, sign-ins and sign-outs don't reach the activity log. */
  CLERK_WEBHOOK_SIGNING_SECRET: z.string().startsWith("whsec_").optional(),
  /** ZeptoMail's SMTP password (the send mail token). Without it, emails wait in the queue unsent. */
  SMTP_PASSWORD: z.string().min(20).optional(),
  /** Who emails come from, on a domain verified in ZeptoMail, such as `PaySplit <noreply@example.com>`. */
  EMAIL_FROM: z.string().includes("@").optional(),
  /** Vercel sends this with the daily job. Without it the job is refused. */
  CRON_SECRET: z.string().min(16).optional(),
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
