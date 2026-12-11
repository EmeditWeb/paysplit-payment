import { type Db, eq, inArray, members, sql } from "@paysplit/db";
import { postgresError } from "./kyc-store.js";
import type { AccountStore } from "./services.js";

/** `onCreated` runs after a new member's record is made, so open admin pages can show them. */
export function createAccountStore(
  db: Db,
  onCreated: (memberId: string) => Promise<void> = async () => {},
): AccountStore {
  const find = async (id: string) =>
    (await db.select().from(members).where(eq(members.id, id)).limit(1))[0] ?? null;

  return {
    exists: async (id) => !!(await find(id)),

    async ensure({ id, email, firstName, lastName }) {
      // Nothing is inserted when the member exists, or when the random account ID is taken: then try another.
      for (let attempt = 0; attempt < 5; attempt++) {
        const found = await find(id);
        if (found) return found;
        const [created] = await db
          .insert(members)
          .values({ id, email, firstName, lastName })
          .onConflictDoNothing()
          .returning();
        if (created) {
          await onCreated(id);
          return created;
        }
      }
      throw new Error("No free account ID after 5 tries");
    },

    async setUsername(memberId, username) {
      try {
        await db.update(members).set({ username, updatedAt: new Date() }).where(eq(members.id, memberId));
        return true;
      } catch (err) {
        if (postgresError(err) === "23505") return false;
        throw err;
      }
    },

    async setNotificationPreferences(memberId, patch) {
      // Merged by the database, so two switches flipped at once are both kept.
      const [row] = await db
        .update(members)
        .set({
          notificationPreferences: sql`${members.notificationPreferences} || ${JSON.stringify(patch)}::jsonb`,
          updatedAt: new Date(),
        })
        .where(eq(members.id, memberId))
        .returning({ preferences: members.notificationPreferences });
      return row?.preferences;
    },

    async takenUsernames(usernames) {
      const rows = await db
        .select({ username: members.username })
        .from(members)
        .where(inArray(members.username, usernames));
      return rows.flatMap((row) => row.username ?? []);
    },
  };
}
