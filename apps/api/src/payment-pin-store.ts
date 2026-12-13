import { type Db, eq, paymentPins, sql } from "@paysplit/db";
import type { PaymentPinStore } from "./services.js";

const maxTries = 5;

export function createPaymentPinStore(db: Db): PaymentPinStore {
  return {
    async state(memberId) {
      const [row] = await db.select().from(paymentPins).where(eq(paymentPins.memberId, memberId));
      return { set: !!row, lockedUntil: row?.lockedUntil ?? null };
    },

    async save(memberId, pinHash) {
      const now = new Date();
      await db
        .insert(paymentPins)
        .values({ memberId, pinHash })
        .onConflictDoUpdate({
          target: paymentPins.memberId,
          set: { pinHash, failedTries: 0, lockedUntil: null, updatedAt: now },
        });
    },

    async check(memberId, pinHash) {
      // One statement: Postgres locks the row while it updates, so tries made at the same moment are counted one by
      // one. Every expression reads the row as it was before this update.
      const { rows } = await db.execute<{ ok: boolean; failed_tries: number; locked_until: Date | null }>(sql`
        update ${paymentPins} set
          failed_tries = case when pin_hash = ${pinHash} or failed_tries >= ${maxTries - 1} then 0 else failed_tries + 1 end,
          locked_until = case when pin_hash <> ${pinHash} and failed_tries >= ${maxTries - 1}
            then now() + interval '30 minutes' else null end,
          updated_at = now()
        where member_id = ${memberId} and (locked_until is null or locked_until <= now())
        returning pin_hash = ${pinHash} as ok, failed_tries, locked_until`);
      const [hit] = rows;
      if (hit?.ok) return "ok";
      if (hit?.locked_until) return { lockedUntil: new Date(hit.locked_until) };
      if (hit) return { triesLeft: maxTries - hit.failed_tries };
      // Nothing was updated: there's no PIN, or it is locked.
      const [row] = await db.select().from(paymentPins).where(eq(paymentPins.memberId, memberId));
      return row?.lockedUntil ? { lockedUntil: row.lockedUntil } : "not_set";
    },
  };
}
