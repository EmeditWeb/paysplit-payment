import { and, type Db, eq, inArray, isNull, members, sql } from "@paysplit/db";
import { postgresError } from "./kyc-store.js";
import type { AccountStore } from "./services.js";
import { usernameChangeableAt } from "./usernames.js";

/** `onCreated` runs after a new member's record is made, so open admin pages can show them. */
/** Tables that only hold this member's own data, in an order that respects their links. */
const ownRows = (id: string) => [
  sql`delete from staff_notification_reads where notification_id in (select id from staff_notifications where member_id = ${id})`,
  sql`delete from staff_notifications where member_id = ${id}`,
  sql`delete from split_rules where member_id = ${id}`,
  sql`delete from wallets where member_id = ${id}`,
  sql`delete from beneficiaries where member_id = ${id}`,
  sql`delete from notifications where member_id = ${id}`,
  sql`delete from kyc_checks where member_id = ${id}`,
  sql`delete from salary_accounts where member_id = ${id}`,
  sql`delete from ledger_accounts where member_id = ${id}`,
];
/** Sign-in secrets and personal files, removed whether the member is deleted or closed. */
const secrets = (id: string) => [
  sql`delete from payment_pins where member_id = ${id}`,
  sql`delete from payment_cards where member_id = ${id}`,
  sql`delete from two_factor_backup_codes where member_id = ${id}`,
  sql`delete from two_factor_sessions where member_id = ${id}`,
  sql`delete from two_factor where member_id = ${id}`,
  sql`delete from email_outbox where member_id = ${id}`,
  sql`delete from files where owner_id = ${id}`,
];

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

    async erase(id) {
      return db.transaction(async (tx) => {
        const [found] = await tx
          .execute<{ account_id: string; money: boolean }>(sql`
          select m.account_id,
            exists (select 1 from journal_entries where member_id = ${id})
            or exists (select 1 from salary_payments where member_id = ${id})
            or exists (select 1 from postings p join ledger_accounts a on a.key = p.account_key where a.member_id = ${id})
            as money
          from members m where m.id = ${id} for update`)
          .then((r) => r.rows);
        if (!found) return "unknown" as const;
        for (const step of secrets(id)) await tx.execute(step);
        if (!found.money) {
          for (const step of ownRows(id)) await tx.execute(step);
          // The log refuses deletes unless this transaction names the member being erased (migration 0018).
          await tx.execute(sql`select set_config('paysplit.erase_member', ${id}, true)`);
          await tx.execute(sql`delete from audit_log where member_id = ${id} or actor_id = ${id}`);
          await tx.execute(sql`delete from members where id = ${id}`);
          await tx.execute(sql`insert into audit_log (actor_id, actor_name, category, level, action, member_id, detail)
            values ('system', 'PaySplit', 'system', 'info', 'setup_change', null,
              ${`A member deleted their sign-in. Account ${found.account_id} had no money history, so all its records were deleted.`})`);
          return "deleted" as const;
        }
        // Money history is kept (FINANCIAL_RULES): erase who they are, and stop anything moving.
        await tx.execute(sql`update members set closed_at = now(), first_name = 'Closed', last_name = 'account',
          email = ${`closed-${found.account_id}@paysplit.invalid`}, username = null, phone_number = null, country = null,
          payday = null, employer_name = null, expected_salary_kobo = null, notification_preferences = '{}'::jsonb,
          guides_seen = '{}' where id = ${id}`);
        await tx.execute(sql`update kyc_checks set id_number_encrypted = 'erased', id_number_hash = 'erased:' || id::text,
          liveness_challenge = null, liveness_challenge_expires_at = null where member_id = ${id}`);
        await tx.execute(
          sql`update split_rules set status = 'paused' where member_id = ${id} and status = 'active'`,
        );
        await tx.execute(sql`insert into audit_log (actor_id, actor_name, category, level, action, member_id, detail)
          values ('system', 'PaySplit', 'system', 'warning', 'setup_change', ${id},
            'Sign-in deleted. Personal details erased and rules paused; money history kept.')`);
        return "closed" as const;
      });
    },
  };
}
