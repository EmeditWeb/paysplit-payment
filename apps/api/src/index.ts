// Entry point for Vercel (Hono is detected and served as a function) and for local dev.
import { createDb, pingDb } from "@paysplit/db";
import { createApp } from "./app";
import { loadEnv } from "./env";
import { createLogger } from "./logger";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const db = env.DATABASE_URL ? createDb(env.DATABASE_URL) : undefined;

const app = createApp({ env, logger, ...(db ? { checkDatabase: () => pingDb(db) } : {}) });

export default app;
export { env, logger };
