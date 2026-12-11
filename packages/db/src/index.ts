import { Pool } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";

export { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm";

import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema.js";

export * from "./schema.js";

// The WebSocket Pool driver supports interactive transactions and row locks, which the ledger needs.
export function createDb(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl });
  return drizzle({ client: pool, schema });
}

export type Db = ReturnType<typeof createDb>;

/** Cheap round trip used by the readiness check. */
export async function pingDb(db: Db): Promise<void> {
  await db.execute(sql`select 1`);
}
