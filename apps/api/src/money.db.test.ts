import {
  beneficiaries,
  createDb,
  type Db,
  emailOutbox,
  eq,
  ledgerAccounts,
  members,
  sql,
} from "@paysplit/db";
import { accounts, displayBalance } from "@paysplit/domain";
import { describe, expect, it } from "vitest";
import { createAccountStore } from "./account-store.js";
import { createKycStore } from "./kyc-store.js";
import { createLogger } from "./logger.js";
import { createMoney } from "./money.js";
import { createMoneyStore } from "./money-store.js";
import { createSimulatedProvider } from "./providers/simulated.js";
import type { Services } from "./services.js";
import { createSplitStore } from "./split-store.js";

// The whole path (salary in, split, payouts, ledger) against the real database, in a transaction that is always
// rolled back. Skipped when DATABASE_URL is not set.
const url = process.env.DATABASE_URL;
const undo = new Error("rollback");
const naira = (n: number) => BigInt(n) * 100n;

describe.skipIf(!url)("money in Postgres", { timeout: 60_000 }, () => {
  /** Member a has a 20% wallet rule and a ₦30,000 payout. Member b has nothing. */
  async function setup(tx: Db, accountNumber: string) {
    const stamp = Date.now().toString(36);
    const a = `user_A${stamp}`;
    const b = `user_B${stamp}`;
    const payments = createSimulatedProvider();
    const kyc = createKycStore(tx);
    for (const id of [a, b]) {
      await tx.insert(members).values({ id, email: "t@example.com", firstName: "T", lastName: "Est" });
      // Salaries only reach members with a salary account at the payment provider, as in the app.
      await kyc.provisionAccount(id, payments.name, async () => ({
        accountNumber: "9900000000",
        bankName: "Test Bank",
        accountName: "T Est",
        providerReference: `order-${id}`,
      }));
    }
    const split = createSplitStore(tx);
    const store = createMoneyStore(tx);
    const background: Promise<unknown>[] = [];
    const services = {
      money: store,
      kyc,
      payments,
      realtime: { publish: async () => {}, access: async () => null },
      background: (work: Promise<unknown>) => void background.push(work),
    } as unknown as Services;
    const money = createMoney(services, createLogger("silent"));
    const settled = () => Promise.all(background.splice(0));
    const wallet = await split.createWallet(a, {
      name: "Emergency",
      category: "Emergency",
      targetKobo: null,
      accent: "green",
    });
    const payee = await split.createBeneficiary(a, {
      name: "ADA",
      resolvedAccountName: "ADA",
      category: "Housing",
      bankCode: "044",
      bankName: "Access Bank",
      accountNumber,
      narration: null,
    });
    const rule = { priority: 1, status: "active" as const };
    await split.createRule(a, {
      ...rule,
      name: "Save",
      walletId: wallet.id,
      beneficiaryId: null,
      fixedKobo: null,
      basisPoints: 2000,
    });
    await split.createRule(a, {
      ...rule,
      name: "Rent",
      walletId: null,
      beneficiaryId: payee.id,
      fixedKobo: naira(30_000),
      basisPoints: null,
    });
    const balance = async (key: string) => {
      const [row] = await tx.select().from(ledgerAccounts).where(eq(ledgerAccounts.key, key));
      return row ? displayBalance(key, row.netDebitKobo) : 0n;
    };
    return { a, b, split, store, money, settled, wallet, payee, balance };
  }

  const rolledBack = (
    work: (x: Awaited<ReturnType<typeof setup>>, tx: Db) => Promise<void>,
    accountNumber = "0690000031",
  ) =>
    createDb(url as string)
      .transaction(async (t) => {
        const tx = t as unknown as Db;
        await work(await setup(tx, accountNumber), tx);
        // "Every entry balances" is checked at commit, which never comes here, so check it now.
        await tx.execute(sql`set constraints all immediate`);
        throw undo;
      })
      .catch((err: unknown) => {
        if (err !== undo) throw err;
      });

  const emailsTo = (tx: Db, memberId: string) =>
    tx.select().from(emailOutbox).where(eq(emailOutbox.memberId, memberId));

  const pay = (memberId: string, amountKobo = naira(100_000)) => ({
    reference: `ps-acct-${memberId}`,
    providerReference: `test-${memberId}`,
    amountKobo,
    senderName: "Talent Nation",
    receivedAt: new Date(),
  });

  it("adds up a month for the summary email", async () => {
    await rolledBack(async ({ a, money, store, settled }) => {
      const from = new Date(Date.now() - 86_400_000);
      await money.receive(pay(a));
      await settled();
      const totals = (await store.monthTotals(from, new Date(Date.now() + 86_400_000))).find(
        (t) => t.memberId === a,
      );
      expect(totals).toEqual({
        memberId: a,
        receivedKobo: naira(100_000),
        walletsKobo: naira(20_000),
        banksKobo: naira(30_000),
        failed: 0,
      });
      expect((await store.monthTotals(from, from)).find((t) => t.memberId === a)).toBeUndefined();
    });
  });

  it("credits a salary once, splits it, pays out, and the ledger agrees", async () => {
    await rolledBack(async ({ a, b, split, money, wallet, payee, balance, store }, tx) => {
      const held = await balance(accounts.providerClearing);
      const flying = await balance(accounts.payoutInFlight);
      await money.receive(pay(a));
      await money.receive(pay(a));

      expect(await balance(accounts.salary(a))).toBe(naira(50_000));
      expect(await balance(accounts.wallet(wallet.id))).toBe(naira(20_000));
      // 100,000 came in and 30,000 went out, so the provider holds 70,000 more: exactly what we owe the member.
      expect((await balance(accounts.providerClearing)) - held).toBe(naira(70_000));
      expect((await balance(accounts.payoutInFlight)) - flying).toBe(0n);

      expect(await store.brokenAccounts()).toEqual([]);
      // The salary was reported twice but emailed once, and the transfer has its receipt email.
      expect((await emailsTo(tx, a)).map((e) => e.key.split(":")[0]).sort()).toEqual([
        "payout-sent",
        "salary",
      ]);

      const summary = await money.summary(a);
      expect(summary).toMatchObject({
        balance: { amountMinor: 5_000_000 },
        latest: { allocated: { amountMinor: 5_000_000 }, remaining: { amountMinor: 5_000_000 } },
        runNow: { parts: [] },
      });
      expect(summary).toMatchObject({
        received: { amountMinor: 10_000_000 },
        distributed: { amountMinor: 5_000_000 },
      });
      expect((await split.rules(a)).map((r) => r.allocatedThisMonthKobo).sort()).toEqual([
        naira(20_000),
        naira(30_000),
      ]);
      expect(summary.cashFlow).toHaveLength(6);
      expect(summary.cashFlow.at(-1)).toMatchObject({
        wallet: { amountMinor: 2_000_000 },
        beneficiary: { amountMinor: 3_000_000 },
      });

      const all = (await money.transactions(a, {})).data;
      expect(all.map((t) => `${t.type} ${t.title} ${t.money.amountMinor} ${t.status}`).sort()).toEqual([
        "beneficiary ADA -3000000 successful",
        "salary Talent Nation 10000000 successful",
        "wallet Emergency -2000000 successful",
      ]);
      // Paging one at a time walks through every row once.
      const ids: string[] = [];
      let cursor: [string, string, string] | null = null;
      do {
        const page = await store.transactions(a, { limit: 1, cursor });
        ids.push(...page.rows.map((r) => r.id));
        cursor = page.next;
      } while (cursor && ids.length < 10);
      expect(ids).toEqual(all.map((t) => t.id));
      expect((await money.transactions(a, { destinationId: payee.id })).data).toHaveLength(1);
      expect((await money.transactions(a, { search: "talent" })).data).toHaveLength(1);
      expect((await money.transactions(a, { search: "%" })).data).toHaveLength(0);

      // A statement ends on the balance the ledger holds, whichever days it starts from.
      const hour = 3_600_000;
      const [since, before, later] = [-1, 1, 2].map((h) => new Date(Date.now() + h * hour)) as [
        Date,
        Date,
        Date,
      ];
      const now = await store.statement(a, { since, before, limit: 10 });
      expect(now.openingKobo).toBe(0n);
      expect(now.rows.map((r) => r.title)[0]).toBe("Talent Nation");
      expect(now.rows.reduce((sum, r) => sum + r.amountKobo, 0n)).toBe(naira(50_000));
      expect(await store.statement(a, { since: before, before: later, limit: 10 })).toEqual({
        openingKobo: naira(50_000),
        rows: [],
      });
      expect(await store.statement(b, { since, before, limit: 10 })).toEqual({ openingKobo: 0n, rows: [] });
      expect((await store.transactions(a, { limit: 10, cursor: null, since: before })).rows).toEqual([]);
      expect((await store.transactions(a, { limit: 10, cursor: null, before })).rows).toHaveLength(3);

      // Another member sees none of it.
      expect((await money.transactions(b, {})).data).toEqual([]);
      await expect(money.transaction(b, ids[0] as string)).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect((await money.summary(b)).balance.amountMinor).toBe(0);
      expect((await money.notifications(a)).map((n) => n.kind).sort()).toEqual(["salary", "transfer"]);
      expect(await money.notifications(b)).toEqual([]);

      // Another member can't mark them, and one that arrives later stays unread.
      const seen = (await money.notifications(a))[0]?.id as string;
      await store.markReadUpTo(b, seen);
      expect((await money.notifications(a)).some((n) => n.read)).toBe(false);
      await tx.execute(
        sql`insert into notifications (member_id, kind, title, body, created_at)
            values (${a}, 'account', 'Later', 'Later', now() + interval '1 second')`,
      );
      await store.markReadUpTo(a, seen);
      expect(
        (await money.notifications(a)).map((n) => [n.title, n.read]).filter(([, read]) => !read),
      ).toEqual([["Later", false]]);
    });
  });

  it("gives the money back when a payout fails, and Run Now tries only that rule again", async () => {
    await rolledBack(async ({ a, money, balance, payee, wallet, settled }, tx) => {
      await money.receive(pay(a));
      expect(await balance(accounts.salary(a))).toBe(naira(80_000));
      expect((await emailsTo(tx, a)).find((e) => e.key.startsWith("payout-failed:"))).toMatchObject({
        subject: "Transfer to ADA failed",
      });
      const [failed] = (await money.transactions(a, { type: "beneficiary" })).data;
      expect(failed).toMatchObject({
        status: "failed",
        reason: expect.stringContaining("back in your salary"),
      });
      expect((await money.summary(a)).runNow).toMatchObject({
        parts: [{ name: "ADA" }],
        fromSalary: { amountMinor: 3_000_000 },
        fromBalance: { amountMinor: 0 },
      });

      await tx
        .update(beneficiaries)
        .set({ accountNumber: "0690000031" })
        .where(eq(beneficiaries.id, payee.id));
      await money.runNow(a);
      await settled();
      expect(await balance(accounts.salary(a))).toBe(naira(50_000));
      expect(await balance(accounts.wallet(wallet.id))).toBe(naira(20_000));
      await expect(money.runNow(a)).rejects.toMatchObject({ code: "CONFLICT" });
      expect(await balance(accounts.salary(a))).toBe(naira(50_000));
    }, "0690000001");
  });

  it("never queues a bank transfer under ₦100, and says why", async () => {
    await rolledBack(async ({ a, money, store, balance, settled, split, wallet }) => {
      const [rent] = (await split.rules(a)).filter((r) => r.beneficiaryId);
      await split.updateRule(a, rent?.id as string, { fixedKobo: naira(10) });
      await money.receive(pay(a));
      await settled();
      // Only the 20% wallet rule moved. The ₦10 never left the salary account, and no payout was made.
      expect(await balance(accounts.salary(a))).toBe(naira(80_000));
      expect(await balance(accounts.wallet(wallet.id))).toBe(naira(20_000));
      expect(await store.openPayouts({ memberId: a })).toEqual([]);
      expect((await money.summary(a)).runNow).toMatchObject({ parts: [], tooSmall: ["ADA"] });
      expect((await store.notifications(a)).map((n) => n.body).join()).toContain(
        "1 skipped: Bank transfers start at ₦100.",
      );
      await expect(money.runNow(a)).rejects.toMatchObject({ code: "CONFLICT" });
    });
  });

  it("says before Run Now how much comes from the newest salary and how much from older money", async () => {
    await rolledBack(async ({ a, money, balance, settled }) => {
      await money.receive(pay(a));
      await settled();
      expect(await balance(accounts.salary(a))).toBe(naira(50_000));
      // A small salary: the 20% rule takes ₦2,000, and the ₦30,000 rule doesn't fit in the ₦8,000 left.
      await money.receive({
        ...pay(a, naira(10_000)),
        providerReference: `test-small-${a}`,
        receivedAt: new Date(Date.now() + 1000),
      });
      expect(await balance(accounts.salary(a))).toBe(naira(58_000));

      expect((await money.summary(a)).runNow).toMatchObject({
        total: { amountMinor: 3_000_000 },
        fromSalary: { amountMinor: 800_000 },
        fromBalance: { amountMinor: 2_200_000 },
      });
      await money.runNow(a);
      await settled();
      expect(await balance(accounts.salary(a))).toBe(naira(28_000));
    });
  });

  it("leaves out salary and split news when the member turned it off, but never a failure", async () => {
    await rolledBack(async ({ a, money }, tx) => {
      const people = createAccountStore(tx);
      await people.setNotificationPreferences(a, { salary: false });
      await people.setNotificationPreferences(a, { email: true });
      const [row] = await tx.select().from(members).where(eq(members.id, a));
      expect(row?.notificationPreferences).toEqual({ salary: false, email: true });
      await money.receive(pay(a));
      expect((await money.notifications(a)).map((n) => n.kind)).toEqual(["failed"]);
      // The failed payout is back, so a statement counts only the salary and the wallet.
      const store = createMoneyStore(tx);
      const hour = 3_600_000;
      const after = new Date(Date.now() + hour);
      const { openingKobo } = await store.statement(a, { since: after, before: after, limit: 1 });
      expect(openingKobo).toBe((await store.summary(a)).balanceKobo);
    }, "0690000001");
  });

  it("settles an unanswered payout later, and only once", async () => {
    await rolledBack(async ({ a, money, balance, store }) => {
      const flying = await balance(accounts.payoutInFlight);
      await money.receive(pay(a));
      expect((await balance(accounts.payoutInFlight)) - flying).toBe(naira(30_000));
      expect((await money.transactions(a, { type: "beneficiary" })).data[0]?.status).toBe("pending");
      const [open] = await store.openPayouts({ memberId: a });
      await money.reconcile(-60_000, a);
      expect((await money.transactions(a, { type: "beneficiary" })).data[0]?.status).toBe("successful");
      const late = { status: "failed" as const, providerTransferId: null, failureReason: "late" };
      expect(await store.settlePayout(open?.reference as string, late)).toBeNull();
      expect((await balance(accounts.payoutInFlight)) - flying).toBe(0n);
      expect(await balance(accounts.salary(a))).toBe(naira(50_000));
    }, "0690000002");
  });

  it("moves money back from a wallet once per key, never more than it holds, never another member's", async () => {
    await rolledBack(async ({ a, b, split, money, balance, wallet }) => {
      await money.receive(pay(a));
      const move = { walletId: wallet.id, amountKobo: naira(5000), key: crypto.randomUUID() };
      await money.moveToSalary(a, move);
      await money.moveToSalary(a, move);
      expect(await balance(accounts.wallet(wallet.id))).toBe(naira(15_000));
      expect(await balance(accounts.salary(a))).toBe(naira(55_000));
      const again = { ...move, key: crypto.randomUUID() };
      await expect(money.moveToSalary(a, { ...again, amountKobo: naira(15_001) })).rejects.toMatchObject({
        code: "VALIDATION_FAILED",
      });
      await expect(money.moveToSalary(b, again)).rejects.toMatchObject({ code: "NOT_FOUND" });
      const titles = (await money.transactions(a, { type: "wallet" })).data.map((t) => t.title);
      expect(titles).toContain("From Emergency");
      expect(await split.wallets(a)).toMatchObject([
        { balanceKobo: naira(15_000), receivedKobo: naira(20_000), movedBackKobo: naira(5000) },
      ]);
    });
  });

  it("sends money between members once per key, never more than the sender has, and both see it", async () => {
    await rolledBack(async ({ a, b, money, balance, settled }, tx) => {
      const username = `b${Date.now().toString(36)}`.slice(0, 20);
      await tx
        .update(members)
        .set({ kycStatus: "approved", username, firstName: "Bola", lastName: "Adeyemi" })
        .where(eq(members.id, b));
      await money.receive(pay(a));
      await settled();
      const before = await balance(accounts.salary(a));
      expect(await money.recipient(a, `@${username.toUpperCase()}`)).toMatchObject({
        name: "Bola Adeyemi",
        username,
      });

      const send = { to: username, amountKobo: naira(10_000), key: crypto.randomUUID() };
      await money.sendToMember(a, send);
      await money.sendToMember(a, send);
      expect(await balance(accounts.salary(a))).toBe(before - naira(10_000));
      expect(await balance(accounts.salary(b))).toBe(naira(10_000));
      // Sent twice with one key: one receipt each, for the sender and the recipient.
      expect((await emailsTo(tx, a)).filter((e) => e.key.startsWith("member-sent:"))).toHaveLength(1);
      expect((await emailsTo(tx, b)).filter((e) => e.key.startsWith("member-received:"))).toHaveLength(1);

      await expect(
        money.sendToMember(a, { ...send, key: crypto.randomUUID(), amountKobo: before }),
      ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
      await expect(
        money.sendToMember(b, { to: username, amountKobo: 1n, key: crypto.randomUUID() }),
      ).rejects.toMatchObject({
        code: "NOT_FOUND",
      });

      const sent = (await money.transactions(a, { type: "transfer" })).data;
      const got = (await money.transactions(b, { type: "transfer" })).data;
      expect(sent).toMatchObject([{ title: "To Bola Adeyemi", money: { amountMinor: -1_000_000 } }]);
      expect(got).toMatchObject([{ title: "From T Est", money: { amountMinor: 1_000_000 } }]);
    });
  });

  it("remembers a webhook it has finished", async () => {
    await rolledBack(async ({ a, store }) => {
      const key = { provider: "simulated" as const, eventId: `charge:${a}` };
      const event = { ...key, type: "charge", payload: {} };
      expect(await store.recordEvent(event)).toBe("new");
      expect(await store.recordEvent(event)).toBe("new");
      await store.finishEvent(key);
      expect(await store.recordEvent(event)).toBe("done");
    });
  });
});
