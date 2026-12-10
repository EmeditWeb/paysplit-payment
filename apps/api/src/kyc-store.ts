import {
  and,
  auditLog,
  type Db,
  desc,
  eq,
  gte,
  kycChecks,
  ledgerAccounts,
  members,
  ne,
  salaryAccounts,
  sql,
} from "@paysplit/db";
import { accounts, type LivenessPrompt, livenessPrompts } from "@paysplit/domain";
import { IdAlreadyApproved, type KycStore } from "./services.js";

/** The Postgres error code, which Drizzle may wrap in `cause`. 23505 unique violation, 23503 still referenced. */
export const postgresError = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.cause?.code ?? e?.code;
};

const parsePrompts = (value: string): LivenessPrompt[] | null => {
  const prompts = value.split(",");
  return prompts.every((p) => livenessPrompts.includes(p as LivenessPrompt))
    ? (prompts as LivenessPrompt[])
    : null;
};

export function createKycStore(db: Db): KycStore {
  return {
    async state(memberId) {
      const [member] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
      if (!member) return { member: null, check: null, account: null };
      const [check] = await db
        .select()
        .from(kycChecks)
        .where(eq(kycChecks.memberId, memberId))
        .orderBy(desc(kycChecks.createdAt))
        .limit(1);
      const [account] = await db
        .select()
        .from(salaryAccounts)
        .where(eq(salaryAccounts.memberId, memberId))
        .limit(1);
      return { member, check: check ?? null, account: account ?? null };
    },

    async saveProfile(m, profile) {
      const names = { email: m.email, firstName: m.firstName, lastName: m.lastName };
      await db
        .insert(members)
        .values({ id: m.id, ...names, ...profile })
        .onConflictDoUpdate({ target: members.id, set: { ...names, ...profile, updatedAt: new Date() } });
    },

    async checksSince(memberId, since) {
      const [row] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(kycChecks)
        .where(and(eq(kycChecks.memberId, memberId), gte(kycChecks.createdAt, since)));
      return row?.n ?? 0;
    },

    async approvedForAnother(idNumberHash, memberId) {
      const [row] = await db
        .select({ id: kycChecks.id })
        .from(kycChecks)
        .where(
          and(
            eq(kycChecks.idNumberHash, idNumberHash),
            eq(kycChecks.status, "approved"),
            ne(kycChecks.memberId, memberId),
          ),
        )
        .limit(1);
      return !!row;
    },

    async startCheck(check) {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(kycChecks)
          .values({ ...check, provider: "dojah" })
          .returning();
        await tx
          .update(members)
          .set({ kycStatus: check.status, kycUpdatedAt: new Date() })
          .where(eq(members.id, check.memberId));
        if (!row) throw new Error("kyc check insert returned no row");
        return row;
      });
    },

    async setChallenge(checkId, prompts, expiresAt) {
      await db
        .update(kycChecks)
        .set({ livenessChallenge: prompts.join(","), livenessChallengeExpiresAt: expiresAt })
        .where(eq(kycChecks.id, checkId));
    },

    async takeChallenge(checkId) {
      // One statement: read the challenge and clear it, so two requests can't both use it.
      const result = await db.execute<{ challenge: string; expires_at: string | Date }>(sql`
        update kyc_checks k
        set liveness_challenge = null, liveness_challenge_expires_at = null
        from (select id, liveness_challenge, liveness_challenge_expires_at from kyc_checks where id = ${checkId} for update) old
        where k.id = old.id and old.liveness_challenge is not null
        returning old.liveness_challenge as challenge, old.liveness_challenge_expires_at as expires_at`);
      const row = result.rows[0];
      const prompts = row ? parsePrompts(row.challenge) : null;
      return row && prompts ? { prompts, expiresAt: new Date(row.expires_at) } : null;
    },

    async recordLiveness(checkId, memberId, r) {
      try {
        await db.transaction(async (tx) => {
          const decided = r.status === "action_required" ? null : new Date();
          await tx
            .update(kycChecks)
            .set({
              selfieAttempts: r.attempt,
              selfieConfidence: r.lowestMatch,
              status: r.status,
              reason: r.reason,
              decidedAt: decided,
            })
            .where(eq(kycChecks.id, checkId));
          await tx
            .update(members)
            .set({ kycStatus: r.status, kycUpdatedAt: new Date() })
            .where(eq(members.id, memberId));
        });
      } catch (err) {
        // The partial unique index refuses a second approval of the same ID number.
        if (postgresError(err) === "23505") throw new IdAlreadyApproved();
        throw err;
      }
    },

    async recordReview(checkId, memberId, r, audit) {
      try {
        return await db.transaction(async (tx) => {
          // Waits for anyone else deciding, then changes nothing if they already did.
          const waiting = await tx
            .update(members)
            .set({ kycStatus: r.status, kycUpdatedAt: new Date() })
            .where(and(eq(members.id, memberId), eq(members.kycStatus, "pending_review")))
            .returning({ id: members.id });
          if (!waiting.length) return false;
          await tx
            .update(kycChecks)
            .set({ ...r, decidedAt: r.status === "action_required" ? null : new Date() })
            .where(eq(kycChecks.id, checkId));
          await tx.insert(auditLog).values(audit);
          return true;
        });
      } catch (err) {
        if (postgresError(err) === "23505") throw new IdAlreadyApproved();
        throw err;
      }
    },

    async provisionAccount(memberId, provider, create) {
      return db.transaction(async (tx) => {
        // The row lock makes concurrent calls wait here, so only the first one ever reaches the provider.
        await tx.execute(sql`select id from members where id = ${memberId} for update`);
        const [existing] = await tx
          .select()
          .from(salaryAccounts)
          .where(eq(salaryAccounts.memberId, memberId))
          .limit(1);
        if (existing) return existing;
        const account = await create();
        const [row] = await tx
          .insert(salaryAccounts)
          .values({ memberId, provider, ...account })
          .returning();
        await tx
          .insert(ledgerAccounts)
          .values({ key: accounts.salary(memberId), kind: "salary", memberId })
          .onConflictDoNothing();
        if (!row) throw new Error("salary account insert returned no row");
        return row;
      });
    },
  };
}
