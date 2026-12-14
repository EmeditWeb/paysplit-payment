import { and, type Db, eq, inArray, isNull, members, sql } from "@paysplit/db";
import { postgresError } from "./kyc-store.js";
import type { AccountStore } from "./services.js";
import { usernameChangeableAt } from "./usernames.js";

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
      // Twice at most: if another save got in between reading and writing, the second read sees it.
      for (let attempt = 0; attempt < 2; attempt++) {
        const current = await find(memberId);
        if (!current || current.username === username) return "saved";
        const now = new Date();
        const lockedUntil = usernameChangeableAt(current.usernameChangedAt);
        if (lockedUntil && lockedUntil > now) return { lockedUntil };
        try {
          const [saved] = await db
            .update(members)
            .set({ username, usernameChangedAt: current.username ? now : null, updatedAt: now })
            // Only if nothing changed since the read above, so two quick saves can't both get through.
            .where(
              and(
                eq(members.id, memberId),
                current.username ? eq(members.username, current.username) : isNull(members.username),
                current.usernameChangedAt
                  ? eq(members.usernameChangedAt, current.usernameChangedAt)
                  : isNull(members.usernameChangedAt),
              ),
            )
            .returning({ id: members.id });
          if (saved) return "saved";
        } catch (err) {
          if (postgresError(err) === "23505") return "taken";
          throw err;
        }
      }
      return "taken";
    },

    async markGuide(memberId, guide) {
      // One statement, so two tabs finishing guides at once both keep theirs.
      await db
        .update(members)
        .set({
          guidesSeen:
            guide === null
              ? sql`'{}'::text[]`
              : sql`case when ${guide} = any(${members.guidesSeen}) then ${members.guidesSeen}
                  else array_append(${members.guidesSeen}, ${guide}::text) end`,
        })
        .where(eq(members.id, memberId));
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
