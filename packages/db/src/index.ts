import { Pool } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";

// The WebSocket Pool driver supports interactive transactions and row locks, which the ledger needs.
// Schema tables are added from Milestone 1.
export function createDb(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl });
  return drizzle({ client: pool });
}

export type Db = ReturnType<typeof createDb>;

/** Cheap round trip used by the readiness check. */
export async function pingDb(db: Db): Promise<void> {
  await db.execute(sql`select 1`);
}
