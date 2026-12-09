import { sql } from "drizzle-orm";
import { integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * Every file a member uploads. The bytes live in object storage (Vercel Blob); this row is the record of it:
 * where it is, what it is, and how big it was before and after we compressed it.
 * ownerId is the Clerk user id until the users table arrives in Milestone 1.
 */
export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id").notNull(),
    purpose: text("purpose", { enum: ["avatar"] }).notNull(),
    url: text("url").notNull(),
    pathname: text("pathname").notNull(),
    contentType: text("content_type").notNull(),
    originalBytes: integer("original_bytes").notNull(),
    bytes: integer("bytes").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    sha256: text("sha256").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // One profile photo per member; replacing it updates the row.
  (t) => [uniqueIndex("files_one_avatar_per_owner").on(t.ownerId).where(sql`${t.purpose} = 'avatar'`)],
);

export type FileRecord = typeof files.$inferSelect;
