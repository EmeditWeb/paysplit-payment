import type {
  BankView,
  BeneficiaryView,
  SetupState,
  SplitRuleView,
  TransactionView,
  WalletView,
} from "@paysplit/contracts";
import { planSplit } from "@paysplit/domain";
import type { Money } from "@paysplit/ui";
import type { Beneficiary, SplitRule, Transaction, Wallet } from "@/screens/fixtures";

/** Everything the split screens show, as the API returned it. */
export type SplitData = {
  setup: SetupState;
  wallets: WalletView[];
  beneficiaries: BeneficiaryView[];
  rules: SplitRuleView[];
};

export const everyInflow = "Every eligible inflow";
export const asItArrives = "As money arrives";

export const ngn = (amountMinor: number): Money => ({ amountMinor, currency: "NGN" });
export const page = <T>(data: T[]) => ({ data, nextCursor: null });

export const toWallet = (w: WalletView): Wallet => ({
  id: w.id,
  name: w.name,
  category: w.category,
  balance: w.balance,
  target: w.target ?? ngn(0),
  basisPoints: w.target ? Math.floor((w.balance.amountMinor * 10_000) / w.target.amountMinor) : 0,
  createdAt: w.createdAt,
  tone: w.accent,
  received: w.received,
  movedBack: w.movedBack,
});

export const toTransaction = (t: TransactionView): Transaction => ({
  id: t.id,
  reference: t.reference,
  destination:
    t.type === "salary"
      ? `Transfer from ${t.title}`
      : t.type === "beneficiary"
        ? `Transfer to ${t.title}`
        : t.title,
  category: t.category,
  createdAt: t.createdAt,
  money: t.money,
  status: t.status,
  destinationType: t.type,
  reason: t.reason,
});

const ruleFor = (data: SplitData, id: string) => data.rules.find((r) => r.destination.id === id);

export const toBeneficiary = (b: BeneficiaryView, data: SplitData): Beneficiary => {
  const active = ruleFor(data, b.id)?.status === "active";
  return {
    id: b.id,
    name: b.name,
    bankName: b.bankName,
    accountNumber: b.accountNumber,
    category: b.category,
    createdAt: b.createdAt,
    nextSplitAt: active ? (data.setup.salarySource?.nextPayday ?? null) : null,
    active,
    narrative: b.narration ?? "",
  };
};

/** Every rule covers any salary as it arrives. */
export const toRule = (r: SplitRuleView): SplitRule => ({
  id: r.id,
  name: r.name,
  destination: r.destination.name,
  allocation: r.allocation,
  status: r.status,
  createdAt: r.createdAt,
  priority: r.priority,
  allocated: r.allocatedThisMonth,
  condition: everyInflow,
  mode: asItArrives,
});

export const linkedRule = (data: SplitData, id: string) => {
  const rule = ruleFor(data, id);
  return rule ? toRule(rule) : undefined;
};

/** Wallets and beneficiaries that don't have a rule yet: each can have one. */
export const withoutRule = <T extends { id: string }>(data: SplitData, items: T[]) =>
  items.filter((item) => !ruleFor(data, item.id));

/**
 * What the rules would do with the expected salary, worked out by the engine that runs real splits. Drafts count, so
 * members see their plan before they are verified.
 */
export function preview(data: SplitData) {
  const salary = data.setup.salarySource?.monthlySalary.amountMinor ?? 0;
  const plan = planSplit({
    salaryKobo: BigInt(salary),
    availableKobo: BigInt(salary),
    rules: data.rules
      .filter((r) => r.status !== "paused")
      .map((r) => ({
        id: r.id,
        destination: r.destination,
        allocation:
          "money" in r.allocation
            ? { fixedKobo: BigInt(r.allocation.money.amountMinor) }
            : { basisPoints: r.allocation.basisPoints },
        priority: r.priority,
        createdAt: new Date(r.createdAt),
      })),
  });
  const allocated = Number(plan.allocatedKobo);
  return {
    parts: plan.allocations.map(({ destination, amountKobo }) => ({
      label: data.rules.find((r) => r.destination.id === destination.id)?.destination.name ?? "",
      money: ngn(Number(amountKobo)),
      basisPoints: salary ? Number((amountKobo * 10_000n) / BigInt(salary)) : 0,
      tone: destination.type === "wallet" ? ("blue" as const) : ("green" as const),
    })),
    salary: ngn(salary),
    allocated: ngn(allocated),
    remaining: ngn(Number(plan.remainderKobo)),
    basisPoints: salary ? Math.floor((allocated * 10_000) / salary) : 0,
  };
}

const nairaInput = (money: Money) => (money.amountMinor / 100).toFixed(2);

export const walletInitial = (w: WalletView): Record<string, string> => ({
  name: w.name,
  category: w.category,
  ...(w.target ? { target: nairaInput(w.target) } : {}),
  accentColor: `${w.accent.charAt(0).toUpperCase()}${w.accent.slice(1)}`,
});

export const beneficiaryInitial = (b: BeneficiaryView): Record<string, string> => ({
  bankName: b.bankName,
  accountNumber: b.accountNumber,
  category: b.category,
  narrative: b.narration ?? "",
});

export const incomeInitial = (source: NonNullable<SetupState["salarySource"]>): Record<string, string> => ({
  employerName: source.employerName,
  monthlySalary: nairaInput(source.monthlySalary),
  payday: String(source.payday),
});

export const bankOptions = (banks: BankView[], setup: SetupState) => {
  const test = setup.testAccount;
  const testBank = banks.find((b) => b.code === test?.bankCode);
  return {
    banks: banks.map((b) => b.name),
    testAccount:
      test && testBank ? { bankName: testBank.name, accountNumber: test.accountNumber } : undefined,
  };
};
