import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { accounts, displayBalance, entries, journal, netDebits } from "./ledger.js";
import { moveTransfer, runStatus } from "./status.js";

describe("journal", () => {
  it("refuses entries that don't balance, have one side, or carry zero postings", () => {
    expect(() => journal("r", "salary_received", [{ account: "salary:u", amountKobo: 5n }])).toThrow(/two/);
    expect(() =>
      journal("r", "salary_received", [
        { account: accounts.providerClearing, amountKobo: 5n },
        { account: "salary:u", amountKobo: -4n },
      ]),
    ).toThrow(/sum to 1/);
    expect(() =>
      journal("r", "salary_received", [
        { account: accounts.providerClearing, amountKobo: 0n },
        { account: "salary:u", amountKobo: 0n },
      ]),
    ).toThrow(/zero/);
    expect(() =>
      entries.allocateToWallet({ reference: "r", userId: "u", walletId: "w", amountKobo: -1n }),
    ).toThrow();
  });

  it("is immutable once built", () => {
    const entry = entries.salaryReceived({ reference: "r", userId: "u", amountKobo: 10n });
    expect(
      Object.isFrozen(entry) && Object.isFrozen(entry.postings) && Object.isFrozen(entry.postings[0]),
    ).toBe(true);
  });
});

describe("a salary's life in the ledger", () => {
  it("ends with the right balances after a split, a paid payout and a failed one", () => {
    const u = "u1";
    const book = [
      entries.salaryReceived({ reference: "payin:1", userId: u, amountKobo: 50_000_000n }),
      entries.allocateToWallet({
        reference: "run:1:rule:a",
        userId: u,
        walletId: "w1",
        amountKobo: 10_000_000n,
      }),
      entries.reservePayout({ reference: "run:1:rule:b", userId: u, amountKobo: 15_000_000n }),
      entries.settlePayout({ reference: "run:1:rule:b:settle", amountKobo: 15_000_000n }),
      entries.reservePayout({ reference: "run:1:rule:c", userId: u, amountKobo: 5_000_000n }),
      entries.reversePayout({ reference: "run:1:rule:c:reverse", userId: u, amountKobo: 5_000_000n }),
      entries.walletToSalary({ reference: "move:1", userId: u, walletId: "w1", amountKobo: 1_000_000n }),
    ];
    const net = netDebits(book);
    const balance = (key: string) => displayBalance(key, net.get(key) ?? 0n);

    expect(balance(accounts.salary(u))).toBe(26_000_000n); // 500k - 100k - 150k - 50k + 50k + 10k
    expect(balance(accounts.wallet("w1"))).toBe(9_000_000n);
    expect(balance(accounts.payoutInFlight)).toBe(0n);
    expect(balance(accounts.providerClearing)).toBe(35_000_000n); // 500k in, 150k paid out
    // What we owe members equals what the provider holds for them.
    expect(balance(accounts.salary(u)) + balance(accounts.wallet("w1"))).toBe(
      balance(accounts.providerClearing),
    );
  });

  it("always sums to zero across any sequence of movements", () => {
    const move = fc.oneof(
      fc
        .bigInt({ min: 1n, max: 10n ** 12n })
        .map((a) => entries.salaryReceived({ reference: "x", userId: "u", amountKobo: a })),
      fc
        .bigInt({ min: 1n, max: 10n ** 12n })
        .map((a) => entries.allocateToWallet({ reference: "x", userId: "u", walletId: "w", amountKobo: a })),
      fc
        .bigInt({ min: 1n, max: 10n ** 12n })
        .map((a) => entries.reservePayout({ reference: "x", userId: "u", amountKobo: a })),
      fc
        .bigInt({ min: 1n, max: 10n ** 12n })
        .map((a) => entries.settlePayout({ reference: "x", amountKobo: a })),
    );
    fc.assert(
      fc.property(fc.array(move, { maxLength: 40 }), (book) => {
        const total = [...netDebits(book).values()].reduce((s, v) => s + v, 0n);
        expect(total).toBe(0n);
      }),
    );
  });
});

describe("statuses", () => {
  it("only allows real transfer moves, and treats a repeat as harmless", () => {
    expect(moveTransfer("queued", "in_flight")).toBe("in_flight");
    expect(moveTransfer("in_flight", "in_flight")).toBe("in_flight");
    expect(() => moveTransfer("succeeded", "failed")).toThrow(/cannot go/);
    expect(() => moveTransfer("reversed", "queued")).toThrow();
  });

  it("works out a run's status from its items", () => {
    expect(runStatus([])).toBe("successful");
    expect(runStatus(["allocated", "succeeded"])).toBe("successful");
    expect(runStatus(["allocated", "in_flight"])).toBe("pending");
    expect(runStatus(["allocated", "skipped"])).toBe("partially_completed");
    expect(runStatus(["skipped", "reversed"])).toBe("failed");
  });
});
