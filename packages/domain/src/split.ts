import { DomainError } from "./errors.js";

/** A split rule as the engine sees it: only active rules are passed in. */
export type SplitRule = {
  id: string;
  destination: { type: "wallet" | "beneficiary"; id: string };
  /** A fixed amount in kobo, or a share of the original salary in basis points (10% = 1000). */
  allocation: { fixedKobo: bigint } | { basisPoints: number };
  /** 1 runs first, 10 runs last. Ties go to the older rule. */
  priority: number;
  createdAt: Date;
};

export type SplitInput = {
  /** The confirmed salary payment. Percentage rules are always a share of this, never of what is left. */
  salaryKobo: bigint;
  /** What can still be split: the whole salary for an automatic run, the unallocated part for Run Now. */
  availableKobo: bigint;
  rules: readonly SplitRule[];
};

export type PlannedAllocation = {
  ruleId: string;
  destination: SplitRule["destination"];
  amountKobo: bigint;
};

export type SkippedRule = {
  ruleId: string;
  destination: SplitRule["destination"];
  /** What the rule asked for. */
  amountKobo: bigint;
  /**
   * insufficient_funds: the full amount was not available (rules are never paid in part). zero_amount: rounds to 0.
   * below_minimum: too small for a bank transfer.
   */
  reason: "insufficient_funds" | "zero_amount" | "below_minimum";
};

export type SplitPlan = {
  allocations: PlannedAllocation[];
  skipped: SkippedRule[];
  allocatedKobo: bigint;
  /** Stays in the salary account. */
  remainderKobo: bigint;
};

const bpsScale = 10_000n;

/** Flutterwave refuses bank transfers under ₦100. Wallets have no minimum: that money never leaves PaySplit. */
export const minBankTransferKobo = 10_000n;
export const bankTransferMinimum = "Bank transfers start at ₦100.";

/** The amount a rule asks for. Percentages round down, so rounding can only leave kobo behind, never invent them. */
export function ruleAmount(rule: SplitRule, salaryKobo: bigint): bigint {
  if ("fixedKobo" in rule.allocation) return rule.allocation.fixedKobo;
  return (salaryKobo * BigInt(rule.allocation.basisPoints)) / bpsScale;
}

/** Priority first, then the older rule, then id so the order is always the same for the same rules. */
export function executionOrder(rules: readonly SplitRule[]): SplitRule[] {
  return [...rules].sort(
    (a, b) =>
      a.priority - b.priority ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

function validate(input: SplitInput) {
  if (input.salaryKobo < 0n) throw new DomainError("INVALID_AMOUNT", "Salary cannot be negative.");
  if (input.availableKobo < 0n)
    throw new DomainError("INVALID_AMOUNT", "Available funds cannot be negative.");
  const ids = new Set<string>();
  for (const rule of input.rules) {
    if (ids.has(rule.id)) throw new DomainError("INVALID_RULE", `Rule ${rule.id} appears twice.`);
    ids.add(rule.id);
    if (!Number.isInteger(rule.priority) || rule.priority < 1 || rule.priority > 10)
      throw new DomainError("INVALID_RULE", "Priority must be a whole number from 1 to 10.");
    if ("fixedKobo" in rule.allocation) {
      if (rule.allocation.fixedKobo <= 0n)
        throw new DomainError("INVALID_RULE", "A fixed amount must be more than zero.");
    } else {
      const bps = rule.allocation.basisPoints;
      if (!Number.isInteger(bps) || bps < 1 || bps > 10_000)
        throw new DomainError("INVALID_RULE", "A percentage must be between 0.01% and 100%.");
    }
  }
}

/**
 * Plans one split run. Pure: the same input always gives the same plan.
 * Rules run in order; a rule that can't be paid in full is skipped (never paid in part) and later, smaller rules
 * still get their chance. A bank transfer under the minimum is skipped too. Whatever is not allocated stays in the salary account.
 */
export function planSplit(input: SplitInput): SplitPlan {
  validate(input);
  let remaining = input.availableKobo;
  const allocations: PlannedAllocation[] = [];
  const skipped: SkippedRule[] = [];
  for (const rule of executionOrder(input.rules)) {
    const amountKobo = ruleAmount(rule, input.salaryKobo);
    const base = { ruleId: rule.id, destination: rule.destination, amountKobo };
    if (amountKobo === 0n) skipped.push({ ...base, reason: "zero_amount" });
    else if (rule.destination.type === "beneficiary" && amountKobo < minBankTransferKobo)
      skipped.push({ ...base, reason: "below_minimum" });
    else if (amountKobo > remaining) skipped.push({ ...base, reason: "insufficient_funds" });
    else {
      allocations.push(base);
      remaining -= amountKobo;
    }
  }
  return {
    allocations,
    skipped,
    allocatedKobo: input.availableKobo - remaining,
    remainderKobo: remaining,
  };
}
