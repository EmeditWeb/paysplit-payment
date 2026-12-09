// Entry point for Vercel (Hono is detected and served as a function) and for local dev.
// Vercel's Hono preset only accepts an entry file that imports from "hono" itself.
import { createDb, pingDb } from "@paysplit/db";
import type { Hono } from "hono";
import { type AppEnv, createApp } from "./app.js";
import { loadEnv } from "./env.js";
import { createLogger } from "./logger.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const db = env.DATABASE_URL ? createDb(env.DATABASE_URL) : undefined;

const app = createApp({ env, logger, ...(db ? { checkDatabase: () => pingDb(db) } : {}) });

export default app satisfies Hono<AppEnv>;
export { env, logger };
