// Entry point for Vercel (Hono is detected and served as a function) and for local dev.
// Vercel's Hono preset only accepts an entry file that imports from "hono" itself.
import { createDb, pingDb } from "@paysplit/db";
import type { Hono } from "hono";
import { createServices } from "./adapters.js";
import { type AppEnv, createApp } from "./app.js";
import { createSmtpMailer } from "./email.js";
import { loadEnv } from "./env.js";
import { createLogger } from "./logger.js";
import { createAbly, noRealtime } from "./providers/ably.js";
import { createDojahProvider } from "./providers/dojah.js";
import { createFaceppReader } from "./providers/facepp.js";
import { fixedAddressFetch } from "./providers/fixed-address.js";
import { createFlutterwave, flutterwaveTestAccount } from "./providers/flutterwave.js";
import { withPaystackLookup } from "./providers/paystack.js";
import { createSimulatedProvider } from "./providers/simulated.js";
import { createTestCards } from "./providers/test-card.js";
import { createIdSecrets } from "./secrets.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const db = env.DATABASE_URL ? createDb(env.DATABASE_URL) : undefined;

const provider = env.FLUTTERWAVE_SECRET_KEY
  ? createFlutterwave({
      secretKey: env.FLUTTERWAVE_SECRET_KEY,
      payoutFetch: env.PAYOUT_PROXY ? fixedAddressFetch(env.PAYOUT_PROXY) : undefined,
    })
  : createSimulatedProvider();

const services =
  db &&
  env.CLERK_SECRET_KEY &&
  env.BLOB_READ_WRITE_TOKEN &&
  env.DOJAH_APP_ID &&
  env.DOJAH_SECRET_KEY &&
  env.KYC_ENCRYPTION_KEY &&
  env.FACEPP_API_KEY &&
  env.FACEPP_API_SECRET
    ? createServices({
        db,
        clerkSecretKey: env.CLERK_SECRET_KEY,
        blobToken: env.BLOB_READ_WRITE_TOKEN,
        authorizedParties: [env.WEB_URL, env.ADMIN_URL],
        verification: createDojahProvider({
          appId: env.DOJAH_APP_ID,
          secretKey: env.DOJAH_SECRET_KEY,
          baseUrl: env.DOJAH_BASE_URL,
        }),
        faceReader: createFaceppReader({
          apiKey: env.FACEPP_API_KEY,
          apiSecret: env.FACEPP_API_SECRET,
          onMeasure: (measure) => logger.info({ measure }, "kyc: face check frame read"),
        }),
        salaryAccounts: provider,
        // Paystack only looks up account names; the bank list and payouts stay with the main provider.
        banks: env.PAYSTACK_SECRET_KEY
          ? withPaystackLookup(provider, {
              secretKey: env.PAYSTACK_SECRET_KEY,
              onFallback: (why) => logger.warn({ why }, "bank lookup: Paystack skipped"),
            })
          : provider,
        payments: provider,
        realtime: env.ABLY_API_KEY ? createAbly({ key: env.ABLY_API_KEY }) : noRealtime,
        // Only a provider in test mode can make test payments.
        testAccount: provider.startTestPayIn ? flutterwaveTestAccount : null,
        cards: createTestCards(),
        idSecrets: createIdSecrets(env.KYC_ENCRYPTION_KEY),
        mailer:
          env.SMTP_PASSWORD && env.EMAIL_FROM
            ? createSmtpMailer({ password: env.SMTP_PASSWORD, from: env.EMAIL_FROM, webUrl: env.WEB_URL })
            : null,
      })
    : undefined;

const app = createApp({
  env,
  logger,
  ...(db ? { checkDatabase: () => pingDb(db) } : {}),
  ...(services ? { services } : {}),
});

export default app satisfies Hono<AppEnv>;
export { env, logger };
