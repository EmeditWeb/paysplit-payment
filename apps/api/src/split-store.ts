import {
  and,
  asc,
  beneficiaries,
  type Db,
  eq,
  ledgerAccounts,
  members,
  paymentCards,
  postings,
  splitItems,
  splitRules,
  sql,
  wallets,
} from "@paysplit/db";
import { accounts, displayBalance } from "@paysplit/domain";
import { postgresError } from "./kyc-store.js";
import { DestinationHasRule, RuleHasHistory, type SplitStore } from "./services.js";

/** Every query is scoped to the member, so an id that belongs to someone else behaves like one that doesn't exist. */
export function createSplitStore(db: Db): SplitStore {
  const ruleNames = {
    rule: splitRules,
    kycStatus: members.kycStatus,
    walletName: wallets.name,
    beneficiaryName: beneficiaries.name,
    allocated: sql<string>`(select coalesce(sum(${splitItems.amountKobo}), 0) from ${splitItems}
      where ${splitItems.ruleId} = ${splitRules.id} and ${splitItems.status} not in ('skipped', 'failed', 'reversed')
      and ${splitItems.createdAt} >= date_trunc('month', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos')`,
  };
  const rules = () =>
    db
      .select(ruleNames)
      .from(splitRules)
      .innerJoin(members, eq(members.id, splitRules.memberId))
      .leftJoin(wallets, eq(wallets.id, splitRules.walletId))
      .leftJoin(beneficiaries, eq(beneficiaries.id, splitRules.beneficiaryId));
  const named = (r: Awaited<ReturnType<typeof rules>>[number]) => ({
    ...r.rule,
    // Nothing runs before the member is verified, so until then a rule that is on is still a draft.
    status: r.rule.status === "active" && r.kycStatus !== "approved" ? ("draft" as const) : r.rule.status,
    destinationName: r.walletName ?? r.beneficiaryName ?? "",
    allocatedThisMonthKobo: BigInt(r.allocated),
  });

  return {
    async progress(memberId) {
      const count = (table: typeof wallets | typeof beneficiaries | typeof splitRules) =>
        sql<boolean>`exists (select 1 from ${table} where ${table.memberId} = ${memberId})`;
      const [row] = await db
        .select({
          member: members,
          hasWallet: count(wallets),
          hasBeneficiary: count(beneficiaries),
          hasRule: count(splitRules),
        })
        .from(members)
        .where(eq(members.id, memberId))
        .limit(1);
      return row ?? null;
    },

    async saveSalarySource(memberId, source) {
      await db
        .update(members)
        .set({ ...source, updatedAt: new Date() })
        .where(eq(members.id, memberId));
    },

    async wallets(memberId) {
      // In the ledger a credit (money into the wallet) is negative and a debit (money out of it) is positive.
      const moved = (sign: "<" | ">") =>
        sql<string>`(select coalesce(sum(abs(${postings.amountKobo})), 0) from ${postings}
          where ${postings.accountKey} = 'wallet:' || ${wallets.id} and ${postings.amountKobo} ${sql.raw(sign)} 0)`;
      const rows = await db
        .select({
          wallet: wallets,
          netDebitKobo: ledgerAccounts.netDebitKobo,
          received: moved("<"),
          movedBack: moved(">"),
        })
        .from(wallets)
        .leftJoin(ledgerAccounts, eq(ledgerAccounts.key, sql`'wallet:' || ${wallets.id}`))
        .where(eq(wallets.memberId, memberId))
        .orderBy(asc(wallets.createdAt));
      return rows.map(({ wallet, netDebitKobo, received, movedBack }) => ({
        ...wallet,
        balanceKobo: displayBalance(accounts.wallet(wallet.id), netDebitKobo ?? 0n),
        receivedKobo: BigInt(received),
        movedBackKobo: BigInt(movedBack),
      }));
    },

    async createWallet(memberId, input) {
      // The wallet and its ledger account appear together, so a split can always post to it.
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(wallets)
          .values({ memberId, ...input })
          .returning();
        if (!row) throw new Error("wallet insert returned no row");
        await tx.insert(ledgerAccounts).values({ key: accounts.wallet(row.id), kind: "wallet", memberId });
        return { ...row, balanceKobo: 0n, receivedKobo: 0n, movedBackKobo: 0n };
      });
    },

    async updateWallet(memberId, id, input) {
      const updated = await db
        .update(wallets)
        .set({ ...input, updatedAt: new Date() })
        .where(and(eq(wallets.id, id), eq(wallets.memberId, memberId)))
        .returning({ id: wallets.id });
      return updated.length > 0;
    },

    async beneficiaries(memberId) {
      return db
        .select()
        .from(beneficiaries)
        .where(eq(beneficiaries.memberId, memberId))
        .orderBy(asc(beneficiaries.createdAt));
    },

    async createBeneficiary(memberId, input) {
      const [row] = await db
        .insert(beneficiaries)
        .values({ memberId, ...input })
        .returning();
      if (!row) throw new Error("beneficiary insert returned no row");
      return row;
    },

    async updateBeneficiary(memberId, id, input) {
      const updated = await db
        .update(beneficiaries)
        .set({ ...input, updatedAt: new Date() })
        .where(and(eq(beneficiaries.id, id), eq(beneficiaries.memberId, memberId)))
        .returning({ id: beneficiaries.id });
      return updated.length > 0;
    },

    async rules(memberId) {
      // The order splits run in: priority, then the older rule.
      const rows = await rules()
        .where(eq(splitRules.memberId, memberId))
        .orderBy(asc(splitRules.priority), asc(splitRules.createdAt), asc(splitRules.id));
      return rows.map(named);
    },

    async createRule(memberId, input) {
      try {
        const [row] = await db
          .insert(splitRules)
          .values({ memberId, ...input })
          .returning({ id: splitRules.id });
        if (!row) throw new Error("rule insert returned no row");
        return row.id;
      } catch (err) {
        if (postgresError(err) === "23505") throw new DestinationHasRule();
        throw err;
      }
    },

    async updateRule(memberId, id, change) {
      const updated = await db
        .update(splitRules)
        .set({ ...change, updatedAt: new Date() })
        .where(and(eq(splitRules.id, id), eq(splitRules.memberId, memberId)))
        .returning({ id: splitRules.id });
      return updated.length > 0;
    },

    async deleteRule(memberId, id) {
      try {
        const deleted = await db
          .delete(splitRules)
          .where(and(eq(splitRules.id, id), eq(splitRules.memberId, memberId)))
          .returning({ id: splitRules.id });
        return deleted.length > 0;
      } catch (err) {
        // split_items keeps the history of what a rule did.
        if (postgresError(err) === "23503") throw new RuleHasHistory();
        throw err;
      }
    },

    async card(memberId) {
      const [row] = await db.select().from(paymentCards).where(eq(paymentCards.memberId, memberId)).limit(1);
      return row ?? null;
    },

    async saveCard(memberId, provider, cardholderName, card) {
      // One card per member: if another request saved one first, that one is kept and returned.
      await db
        .insert(paymentCards)
        .values({ memberId, provider, cardholderName, ...card })
        .onConflictDoNothing({ target: paymentCards.memberId });
      const row = await this.card(memberId);
      if (!row) throw new Error("card insert returned no row");
      return row;
    },
  };
}
