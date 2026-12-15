import { createDb, type Db, eq, ledgerAccounts, members, paymentPins, sql } from "@paysplit/db";
import { accounts, displayBalance } from "@paysplit/domain";
import { describe, expect, it } from "vitest";
import { createMoneyStore } from "./money-store.js";
import { createPaymentPinStore } from "./payment-pin-store.js";
import { NotEnoughMoney } from "./services.js";
import { createSplitStore } from "./split-store.js";

const url = process.env.DATABASE_URL;
const undo = new Error("rollback");

async function rolledBack(db: Db, work: (tx: Db) => Promise<void>) {
  await expect(
    db.transaction(async (tx) => {
      await tx.execute(sql`set local statement_timeout = '15s'`);
      await work(tx as unknown as Db);
      await tx.execute(sql`set constraints all immediate`);
      throw undo;
    }),
  ).rejects.toBe(undo);
}

async function member(tx: Db) {
  const id = `test_${crypto.randomUUID()}`;
  await tx.insert(members).values({ id, email: "review@example.com", firstName: "Test", lastName: "Member" });
  return id;
}

async function balance(tx: Db, key: string) {
  const [row] = await tx.select().from(ledgerAccounts).where(eq(ledgerAccounts.key, key));
  if (!row) throw new Error("Expected ledger account");
  return displayBalance(key, row.netDebitKobo);
}

async function fund(tx: Db, memberId: string) {
  const result = await createMoneyStore(tx).receiveSalary({
    memberId,
    provider: "simulated",
    providerReference: crypto.randomUUID(),
    amountKobo: 10_000n,
    senderName: "Test Employer",
    receivedAt: new Date(),
  });
  expect(result).toBe("received");
}

describe.skipIf(!url)("ledger and PIN controls in Postgres", { timeout: 60_000 }, () => {
  async function withDatabase(work: (db: Db) => Promise<void>) {
    const db = createDb(url as string);
    try {
      await work(db);
    } finally {
      await db.$client.end();
    }
  }

  it("serializes concurrent credits on the shared clearing account and releases the lock on rollback", async () => {
    await withDatabase(async (db) => {
      // Each session can see its own uncommitted member. Only the system account is shared.
      let second: Promise<void> | undefined;
      try {
        await rolledBack(db, async (first) => {
          const initial = await balance(first, accounts.providerClearing);
          const a = await member(first);
          await fund(first, a);
          expect(await balance(first, accounts.salary(a))).toBe(10_000n);
          expect(await balance(first, accounts.providerClearing)).toBe(initial + 10_000n);

          let secondPid: number | undefined;
          let failed = false;
          second = rolledBack(db, async (tx) => {
            const b = await member(tx);
            const { rows } = await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
            secondPid = rows[0]?.pid;
            await fund(tx, b);
            expect(await balance(tx, accounts.salary(b))).toBe(10_000n);
            expect(await balance(tx, accounts.providerClearing)).toBe(initial + 10_000n);
          });
          // Observe the wait before releasing the first transaction. Always join the second in finally.
          void second.catch(() => {
            failed = true;
          });
          const deadline = Date.now() + 10_000;
          while (!failed && Date.now() < deadline) {
            if (secondPid !== undefined) {
              const { rows } = await first.execute<{ waiting: boolean }>(
                sql`select pg_backend_pid() = any(pg_blocking_pids(${secondPid}::int)) as waiting`,
              );
              if (rows[0]?.waiting) return;
            }
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          throw new Error("Did not observe the second credit waiting for the first transaction");
        });
      } finally {
        await second;
      }
    });
  });

  it("posts one transfer per key and refuses a second debit beyond the remaining salary", async () => {
    await withDatabase((db) =>
      rolledBack(db, async (tx) => {
        const a = await member(tx);
        const b = await member(tx);
        await fund(tx, a);
        const store = createMoneyStore(tx);
        const transfer = { toId: b, amountKobo: 6_000n, key: crypto.randomUUID() };
        expect(await store.sendToMember(a, transfer)).toBe("sent");
        expect(await store.sendToMember(a, transfer)).toBe("repeat");
        await expect(store.sendToMember(a, { ...transfer, key: crypto.randomUUID() })).rejects.toBeInstanceOf(
          NotEnoughMoney,
        );
        expect(await balance(tx, accounts.salary(a))).toBe(4_000n);
        expect(await balance(tx, accounts.salary(b))).toBe(6_000n);
      }),
    );
  });

  it("allocates a rule once and conserves funds across repeated and overdrawn wallet moves", async () => {
    await withDatabase((db) =>
      rolledBack(db, async (tx) => {
        const a = await member(tx);
        await fund(tx, a);
        const store = createMoneyStore(tx);
        const split = createSplitStore(tx);
        const wallet = await split.createWallet(a, {
          name: "Test savings",
          category: "Savings",
          targetKobo: null,
          accent: "blue",
        });
        await split.createRule(a, {
          name: "Save",
          walletId: wallet.id,
          beneficiaryId: null,
          fixedKobo: 6_000n,
          basisPoints: null,
          priority: 1,
          status: "active",
        });
        expect(await store.runNow(a)).toBe(true);
        expect(await store.runNow(a)).toBe(false);
        expect(await balance(tx, accounts.wallet(wallet.id))).toBe(6_000n);
        expect(await balance(tx, accounts.salary(a))).toBe(4_000n);
        const move = { walletId: wallet.id, amountKobo: 4_000n, key: crypto.randomUUID() };
        expect(await store.moveToSalary(a, move)).toBe(true);
        expect(await store.moveToSalary(a, move)).toBe(true);
        await expect(store.moveToSalary(a, { ...move, key: crypto.randomUUID() })).rejects.toBeInstanceOf(
          NotEnoughMoney,
        );
        expect(await balance(tx, accounts.wallet(wallet.id))).toBe(2_000n);
        expect(await balance(tx, accounts.salary(a))).toBe(8_000n);
      }),
    );
  });

  it.each(["sequential", "concurrent"])(
    "counts five %s PIN failures and locks just that member for 30 minutes",
    async (mode) => {
      await withDatabase((db) =>
        rolledBack(db, async (tx) => {
          const a = await member(tx);
          const b = await member(tx);
          const pins = createPaymentPinStore(tx);
          await pins.save(a, "fixture-a");
          await pins.save(b, "fixture-b");
          const attempt = () => pins.check(a, "fixture-mismatch");
          // Matches account-store.db.test.ts. Concurrent calls share one transaction and connection.
          const results = [];
          if (mode === "concurrent") results.push(...(await Promise.all(Array.from({ length: 5 }, attempt))));
          else for (let index = 0; index < 5; index++) results.push(await attempt());
          const expected = [4, 3, 2, 1].map((triesLeft) => ({ triesLeft }));
          const { rows } = await tx.execute<{ expiry: string }>(
            sql`select (now() + interval '30 minutes')::text as expiry`,
          );
          const lockedUntil = new Date(rows[0]?.expiry ?? "");
          const outcomes = [...expected, { lockedUntil }];
          expect(results).toHaveLength(5);
          expect(results).toEqual(mode === "concurrent" ? expect.arrayContaining(outcomes) : outcomes);
          expect(await pins.check(a, "fixture-a")).toEqual({ lockedUntil });
          expect(await pins.state(a)).toEqual({ set: true, lockedUntil });
          expect(await pins.check(b, "fixture-b")).toBe("ok");
          // Postgres now() is fixed for this transaction. Move only the fixture's expiry to that boundary.
          await tx.update(paymentPins).set({ lockedUntil: sql`now()` }).where(eq(paymentPins.memberId, a));
          expect(await pins.check(a, "fixture-a")).toBe("ok");
          expect(await pins.state(a)).toEqual({ set: true, lockedUntil: null });
          expect(await attempt()).toEqual({ triesLeft: 4 });
        }),
      );
    },
  );
});
