import { createDb, type Db, eq, ledgerAccounts, members, splitItems, splitRuns } from "@paysplit/db";
import { accounts } from "@paysplit/domain";
import { describe, expect, it } from "vitest";
import { DestinationHasRule, RuleHasHistory } from "./services.js";
import { createSplitStore } from "./split-store.js";

// Runs against the migrated database in a transaction that is always rolled back, so it leaves nothing behind.
// Skipped when DATABASE_URL is not set.
const url = process.env.DATABASE_URL;
const undo = new Error("rollback");

// Each query is a round trip to the remote database, so these need more than the default five seconds.
describe.skipIf(!url)("split store in Postgres", { timeout: 30_000 }, () => {
  const inRolledBackTx = (
    work: (store: ReturnType<typeof createSplitStore>, tx: Db, ids: [string, string]) => Promise<void>,
  ) =>
    createDb(url as string)
      .transaction(async (tx) => {
        const ids: [string, string] = [`test_a_${Date.now()}`, `test_b_${Date.now()}`];
        for (const id of ids)
          await tx.insert(members).values({ id, email: "t@example.com", firstName: "T", lastName: "Est" });
        await work(createSplitStore(tx as unknown as Db), tx as unknown as Db, ids);
        throw undo;
      })
      .catch((err: unknown) => {
        if (err !== undo) throw err;
      });
  const wallet = { name: "Fees", category: "Savings", targetKobo: null, accent: "green" as const };
  const payee = {
    name: "FORREST GREEN",
    resolvedAccountName: "FORREST GREEN",
    category: "Housing",
    bankCode: "044",
    bankName: "Access Bank",
    accountNumber: "0690000031",
    narration: null,
  };
  const rule = (walletId: string | null, beneficiaryId: string | null, priority: number) => ({
    name: "R",
    walletId,
    beneficiaryId,
    fixedKobo: 100n,
    basisPoints: null,
    priority,
    status: "active" as const,
  });

  it("stores setup, scoped to the member, with a ledger account for each wallet", async () => {
    await inRolledBackTx(async (store, tx, [a, b]) => {
      await store.saveSalarySource(a, { employerName: "TN", expectedSalaryKobo: 85_000_000n, payday: 28 });
      const w = await store.createWallet(a, wallet);
      const p = await store.createBeneficiary(a, payee);
      const [ledger] = await tx
        .select()
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.key, accounts.wallet(w.id)));
      expect(ledger).toMatchObject({ kind: "wallet", memberId: a });
      // A credit of 250 to the wallet reads as a balance of 250.
      await tx
        .update(ledgerAccounts)
        .set({ netDebitKobo: -250n })
        .where(eq(ledgerAccounts.key, accounts.wallet(w.id)));
      expect(await store.wallets(a)).toMatchObject([{ id: w.id, balanceKobo: 250n }]);

      await store.createRule(a, rule(w.id, null, 5));
      const payeeRule = await store.createRule(a, rule(null, p.id, 1));
      expect((await store.rules(a)).map((r) => r.destinationName)).toEqual(["FORREST GREEN", "Fees"]);
      expect(await store.progress(a)).toMatchObject({ hasWallet: true, hasBeneficiary: true, hasRule: true });

      expect(await store.progress(b)).toMatchObject({
        hasWallet: false,
        hasBeneficiary: false,
        hasRule: false,
      });
      expect(await store.wallets(b)).toEqual([]);
      expect(await store.updateWallet(b, w.id, { ...wallet, name: "Mine now" })).toBe(false);
      expect(await store.updateBeneficiary(b, p.id, payee)).toBe(false);
      expect(await store.updateRule(b, payeeRule, { status: "paused" })).toBe(false);
      expect(await store.deleteRule(b, payeeRule)).toBe(false);
      expect(await store.deleteRule(a, payeeRule)).toBe(true);
    });
  });

  it("refuses a second rule for a destination", async () => {
    await inRolledBackTx(async (store, _tx, [a]) => {
      const w = await store.createWallet(a, wallet);
      await store.createRule(a, rule(w.id, null, 5));
      await expect(store.createRule(a, rule(w.id, null, 6))).rejects.toBeInstanceOf(DestinationHasRule);
    });
  });

  it("refuses to delete a rule that a split has used", async () => {
    await inRolledBackTx(async (store, tx, [a]) => {
      const w = await store.createWallet(a, wallet);
      const ruleId = await store.createRule(a, rule(w.id, null, 5));
      const [run] = await tx
        .insert(splitRuns)
        .values({
          memberId: a,
          kind: "manual",
          salaryKobo: 100n,
          availableKobo: 100n,
          allocatedKobo: 100n,
          status: "successful",
        })
        .returning();
      await tx
        .insert(splitItems)
        .values({ runId: run?.id as string, ruleId, walletId: w.id, amountKobo: 100n, status: "allocated" });
      await expect(store.deleteRule(a, ruleId)).rejects.toBeInstanceOf(RuleHasHistory);
    });
  });

  it("keeps one card per member", async () => {
    await inRolledBackTx(async (store, _tx, [a]) => {
      const card = {
        providerReference: "test_card_1",
        brand: "mastercard" as const,
        last4: "4444",
        expiryMonth: 1,
        expiryYear: 2030,
      };
      const first = await store.saveCard(a, "test", "T Est", card);
      expect(await store.saveCard(a, "test", "T Est", { ...card, last4: "3222" })).toEqual(first);
    });
  });
});
