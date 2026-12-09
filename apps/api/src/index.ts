// Entry point for Vercel (Hono is detected and served as a function) and for local dev.
// Vercel's Hono preset only accepts an entry file that imports from "hono" itself.
import { createDb, pingDb } from "@paysplit/db";
import type { Hono } from "hono";
import { createServices } from "./adapters.js";
import { type AppEnv, createApp } from "./app.js";
import { loadEnv } from "./env.js";
import { createLogger } from "./logger.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const db = env.DATABASE_URL ? createDb(env.DATABASE_URL) : undefined;

const services =
  db && env.CLERK_SECRET_KEY && env.BLOB_READ_WRITE_TOKEN
    ? createServices({
        db,
        clerkSecretKey: env.CLERK_SECRET_KEY,
        blobToken: env.BLOB_READ_WRITE_TOKEN,
        authorizedParties: [env.WEB_URL, env.ADMIN_URL],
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
