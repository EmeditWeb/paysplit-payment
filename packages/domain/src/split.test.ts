import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DomainError } from "./errors.js";
import { executionOrder, minBankTransferKobo, planSplit, ruleAmount, type SplitRule } from "./split.js";

const day = (n: number) => new Date(Date.UTC(2026, 0, n));
const wallet = (id: string) => ({ type: "wallet" as const, id });
const rule = (id: string, allocation: SplitRule["allocation"], priority = 5, created = 1): SplitRule => ({
  id,
  destination: wallet(`w-${id}`),
  allocation,
  priority,
  createdAt: day(created),
});

describe("ruleAmount", () => {
  it("takes a percentage of the original salary and rounds down", () => {
    // 33.33% of ₦1,000.01 is 33,330.33 kobo: the third of a kobo stays behind.
    expect(ruleAmount(rule("a", { basisPoints: 3333 }), 100_001n)).toBe(33_330n);
    expect(ruleAmount(rule("a", { basisPoints: 10_000 }), 100_001n)).toBe(100_001n);
  });
});

describe("planSplit", () => {
  it("runs rules by priority, then oldest first", () => {
    const rules = [
      rule("late", { fixedKobo: 100n }, 1, 9),
      rule("early", { fixedKobo: 100n }, 1, 2),
      rule("low", { fixedKobo: 100n }, 9, 1),
    ];
    expect(executionOrder(rules).map((r) => r.id)).toEqual(["early", "late", "low"]);
  });

  it("splits a salary and leaves the rest in the salary account", () => {
    const plan = planSplit({
      salaryKobo: 50_000_000n,
      availableKobo: 50_000_000n,
      rules: [rule("rent", { basisPoints: 3000 }, 1), rule("savings", { fixedKobo: 10_000_000n }, 2)],
    });
    expect(plan.allocations.map((a) => [a.ruleId, a.amountKobo])).toEqual([
      ["rent", 15_000_000n],
      ["savings", 10_000_000n],
    ]);
    expect(plan.remainderKobo).toBe(25_000_000n);
  });

  it("skips a rule it can't pay in full, and still pays smaller later rules", () => {
    const plan = planSplit({
      salaryKobo: 1_000n,
      availableKobo: 1_000n,
      rules: [
        rule("a", { fixedKobo: 700n }, 1),
        rule("b", { fixedKobo: 500n }, 2),
        rule("c", { fixedKobo: 300n }, 3),
      ],
    });
    expect(plan.allocations.map((a) => a.ruleId)).toEqual(["a", "c"]);
    expect(plan.skipped).toEqual([
      { ruleId: "b", destination: wallet("w-b"), amountKobo: 500n, reason: "insufficient_funds" },
    ]);
    expect(plan.remainderKobo).toBe(0n);
  });

  it("uses the original salary for percentages on Run Now, but only splits what is left", () => {
    // ₦500 salary, ₦100 still unallocated: a 30% rule wants ₦150, which isn't there, so it is skipped.
    const plan = planSplit({
      salaryKobo: 50_000n,
      availableKobo: 10_000n,
      rules: [rule("a", { basisPoints: 3000 }), rule("b", { basisPoints: 1000 }, 6)],
    });
    expect(plan.skipped.map((s) => s.ruleId)).toEqual(["a"]);
    expect(plan.allocations).toEqual([{ ruleId: "b", destination: wallet("w-b"), amountKobo: 5_000n }]);
  });

  it("skips a percentage that rounds to zero kobo", () => {
    const plan = planSplit({ salaryKobo: 50n, availableKobo: 50n, rules: [rule("a", { basisPoints: 1 })] });
    expect(plan.skipped[0]?.reason).toBe("zero_amount");
    expect(plan.remainderKobo).toBe(50n);
  });

  it("skips a bank transfer under ₦100, and never a wallet for being small", () => {
    const toBank = (r: SplitRule): SplitRule => ({
      ...r,
      destination: { type: "beneficiary", id: `b-${r.id}` },
    });
    const plan = planSplit({
      salaryKobo: 100_000n,
      availableKobo: 100_000n,
      rules: [
        toBank(rule("ten-naira", { fixedKobo: 1_000n }, 1)),
        toBank(rule("just-under", { fixedKobo: 9_999n }, 2)),
        toBank(rule("exactly", { fixedKobo: 10_000n }, 3)),
        toBank(rule("five-percent", { basisPoints: 500 }, 4)),
        rule("wallet", { fixedKobo: 1_000n }, 5),
      ],
    });
    expect(plan.allocations.map((a) => [a.ruleId, a.amountKobo])).toEqual([
      ["exactly", 10_000n],
      ["wallet", 1_000n],
    ]);
    expect(plan.skipped.map((s) => [s.ruleId, s.amountKobo, s.reason])).toEqual([
      ["ten-naira", 1_000n, "below_minimum"],
      ["just-under", 9_999n, "below_minimum"],
      ["five-percent", 5_000n, "below_minimum"],
    ]);
    expect(plan.remainderKobo).toBe(89_000n);
  });

  it("rejects bad input", () => {
    const bad =
      (rules: SplitRule[], salary = 100n) =>
      () =>
        planSplit({ salaryKobo: salary, availableKobo: salary, rules });
    expect(bad([], -1n)).toThrow(DomainError);
    expect(bad([rule("a", { fixedKobo: 0n })])).toThrow(/more than zero/);
    expect(bad([rule("a", { basisPoints: 10_001 })])).toThrow(/percentage/);
    expect(bad([rule("a", { basisPoints: 12.5 })])).toThrow(/percentage/);
    expect(bad([rule("a", { fixedKobo: 1n }, 11)])).toThrow(/Priority/);
    expect(bad([rule("a", { fixedKobo: 1n }), rule("a", { fixedKobo: 2n })])).toThrow(/twice/);
  });
});

// Random salaries, destinations and rule sets: the money invariants must hold for every one of them.
const arbitraryRule = (id: number) =>
  fc
    .record({
      fixed: fc.boolean(),
      bank: fc.boolean(),
      fixedKobo: fc.bigInt({ min: 1n, max: 5_000_000_000n }),
      basisPoints: fc.integer({ min: 1, max: 10_000 }),
      priority: fc.integer({ min: 1, max: 10 }),
      created: fc.integer({ min: 1, max: 28 }),
    })
    .map(
      (r): SplitRule => ({
        ...rule(
          String(id),
          r.fixed ? { fixedKobo: r.fixedKobo } : { basisPoints: r.basisPoints },
          r.priority,
          r.created,
        ),
        destination: { type: r.bank ? "beneficiary" : "wallet", id: `d-${id}` },
      }),
    );
const arbitraryInput = fc
  .record({
    salaryKobo: fc.bigInt({ min: 0n, max: 10_000_000_000_000n }),
    share: fc.integer({ min: 0, max: 100 }),
    ruleCount: fc.integer({ min: 0, max: 12 }),
  })
  .chain(({ salaryKobo, share, ruleCount }) =>
    fc
      .tuple(...Array.from({ length: ruleCount }, (_, i) => arbitraryRule(i)))
      .map((rules) => ({ salaryKobo, availableKobo: (salaryKobo * BigInt(share)) / 100n, rules })),
  );

describe("planSplit invariants", () => {
  it("never creates or loses a kobo", () => {
    fc.assert(
      fc.property(arbitraryInput, (input) => {
        const plan = planSplit(input);
        const total = plan.allocations.reduce((sum, a) => sum + a.amountKobo, 0n);
        expect(total).toBe(plan.allocatedKobo);
        expect(plan.allocatedKobo + plan.remainderKobo).toBe(input.availableKobo);
        expect(plan.remainderKobo >= 0n).toBe(true);
      }),
      { numRuns: 2_000 },
    );
  });

  it("pays every rule in full or not at all, and accounts for every rule", () => {
    fc.assert(
      fc.property(arbitraryInput, (input) => {
        const plan = planSplit(input);
        for (const a of plan.allocations) {
          const r = input.rules.find((x) => x.id === a.ruleId);
          expect(r && a.amountKobo === ruleAmount(r, input.salaryKobo)).toBe(true);
          expect(a.amountKobo > 0n).toBe(true);
          if (a.destination.type === "beneficiary") expect(a.amountKobo >= minBankTransferKobo).toBe(true);
        }
        expect(plan.allocations.length + plan.skipped.length).toBe(input.rules.length);
      }),
      { numRuns: 2_000 },
    );
  });

  it("only skips for lack of funds when the funds really were short", () => {
    fc.assert(
      fc.property(arbitraryInput, (input) => {
        const plan = planSplit(input);
        // Replay the order: at each skipped rule, what was left must be less than the rule asked for.
        let left = input.availableKobo;
        for (const r of executionOrder(input.rules)) {
          const done = plan.allocations.find((a) => a.ruleId === r.id);
          const skip = plan.skipped.find((s) => s.ruleId === r.id);
          if (done) left -= done.amountKobo;
          else if (skip?.reason === "insufficient_funds") expect(skip.amountKobo > left).toBe(true);
        }
      }),
      { numRuns: 2_000 },
    );
  });

  it("gives the same plan whatever order the rules arrive in", () => {
    fc.assert(
      fc.property(arbitraryInput, fc.integer(), (input, seed) => {
        const shuffled = [...input.rules].sort(
          (a, b) => ((a.id.charCodeAt(0) ^ seed) & 7) - ((b.id.charCodeAt(0) ^ seed) & 7),
        );
        expect(planSplit({ ...input, rules: shuffled })).toEqual(planSplit(input));
      }),
      { numRuns: 500 },
    );
  });
});
