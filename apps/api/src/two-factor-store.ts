import {
  and,
  type Db,
  eq,
  isNotNull,
  isNull,
  lt,
  sql,
  twoFactor,
  twoFactorBackupCodes,
  twoFactorSessions,
} from "@paysplit/db";
import type { TwoFactorStore } from "./services.js";

/** A sign-in never lasts this long, so an older row is for one that has ended. */
const keepSessions = sql`now() - interval '30 days'`;

export function createTwoFactorStore(db: Db): TwoFactorStore {
  const pass = (tx: Pick<Db, "insert">, memberId: string, sessionId: string) =>
    tx.insert(twoFactorSessions).values({ memberId, sessionId }).onConflictDoNothing();
  const saveCodes = async (tx: Pick<Db, "insert" | "delete">, memberId: string, hashes: string[]) => {
    await tx.delete(twoFactorBackupCodes).where(eq(twoFactorBackupCodes.memberId, memberId));
    await tx.insert(twoFactorBackupCodes).values(hashes.map((codeHash) => ({ memberId, codeHash })));
  };

  return {
    async state(memberId, sessionId) {
      const [row] = await db
        .select({
          passed: sql<boolean>`exists (select 1 from ${twoFactorSessions}
            where ${twoFactorSessions.sessionId} = ${sessionId} and ${twoFactorSessions.memberId} = ${memberId})`,
        })
        .from(twoFactor)
        .where(and(eq(twoFactor.memberId, memberId), isNotNull(twoFactor.confirmedAt)));
      return row ? { enabled: true, passed: row.passed } : { enabled: false, passed: true };
    },

    async find(memberId) {
      const [row] = await db.select().from(twoFactor).where(eq(twoFactor.memberId, memberId));
      return row ?? null;
    },

    async begin(memberId, secretEncrypted) {
      const saved = await db
        .insert(twoFactor)
        .values({ memberId, secretEncrypted })
        .onConflictDoUpdate({
          target: twoFactor.memberId,
          set: { secretEncrypted, createdAt: new Date() },
          // Never swaps the key of someone who already turned it on.
          setWhere: isNull(twoFactor.confirmedAt),
        })
        .returning({ id: twoFactor.memberId });
      return saved.length > 0;
    },

    async turnOn(memberId, { secretEncrypted, step, codeHashes, sessionId }) {
      return db.transaction(async (tx) => {
        const on = await tx
          .update(twoFactor)
          .set({ confirmedAt: new Date(), lastStep: step })
          .where(
            and(
              eq(twoFactor.memberId, memberId),
              eq(twoFactor.secretEncrypted, secretEncrypted),
              isNull(twoFactor.confirmedAt),
            ),
          )
          .returning({ id: twoFactor.memberId });
        if (!on.length) return false;
        await saveCodes(tx, memberId, codeHashes);
        await pass(tx, memberId, sessionId);
        return true;
      });
    },

    async useStep(memberId, step) {
      const used = await db
        .update(twoFactor)
        .set({ lastStep: step })
        .where(and(eq(twoFactor.memberId, memberId), lt(twoFactor.lastStep, step)))
        .returning({ id: twoFactor.memberId });
      return used.length > 0;
    },

    async useBackupCode(memberId, codeHash) {
      const used = await db
        .delete(twoFactorBackupCodes)
        .where(and(eq(twoFactorBackupCodes.memberId, memberId), eq(twoFactorBackupCodes.codeHash, codeHash)))
        .returning({ codeHash: twoFactorBackupCodes.codeHash });
      return used.length > 0;
    },

    async pass(memberId, sessionId) {
      await db
        .delete(twoFactorSessions)
        .where(and(eq(twoFactorSessions.memberId, memberId), lt(twoFactorSessions.passedAt, keepSessions)));
      await pass(db, memberId, sessionId);
    },

    async replaceBackupCodes(memberId, hashes) {
      await db.transaction((tx) => saveCodes(tx, memberId, hashes));
    },

    async turnOff(memberId) {
      await db.transaction(async (tx) => {
        for (const table of [twoFactorSessions, twoFactorBackupCodes, twoFactor])
          await tx.delete(table).where(eq(table.memberId, memberId));
      });
    },
  };
}
