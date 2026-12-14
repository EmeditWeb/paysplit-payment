import { z } from "zod";
import { Money } from "./common.js";

/** Salary source, wallets, beneficiaries, split rules and the member's card. */

export const destinationCategories = [
  "Emergency",
  "Savings",
  "Vacation",
  "Investment",
  "Food & Drinks",
  "Family Support",
  "Housing",
] as const;
export const walletAccents = ["green", "blue", "purple"] as const;

const name = (max: number) =>
  z.string().trim().min(1, "This is required.").max(max, `Use ${max} characters or fewer.`);
/** More than zero, and at most ten billion naira, far above any salary but well inside a safe integer. */
export const PositiveMoney = Money.extend({
  amountMinor: z
    .number()
    .int()
    .positive("Enter an amount above zero.")
    .max(1_000_000_000_000, "That amount is too large."),
});

export const SalarySourceInput = z.object({
  employerName: name(100),
  monthlySalary: PositiveMoney,
  payday: z.number().int().min(1, "Enter a day from 1 to 31.").max(31, "Enter a day from 1 to 31."),
});

export const SetupState = z.object({
  /** The first part of setup that is still missing. */
  nextStep: z.enum(["income", "wallet", "recipient", "rule", "complete"]),
  salarySource: SalarySourceInput.extend({ nextPayday: z.iso.datetime() }).nullable(),
  /** Set in test mode: the one account the bank lookup knows, so a tester can fill it in. */
  testAccount: z.object({ bankCode: z.string(), accountNumber: z.string() }).nullable(),
});
export type SetupState = z.infer<typeof SetupState>;

export const WalletInput = z.object({
  name: name(60),
  category: z.enum(destinationCategories),
  target: PositiveMoney.nullable().default(null),
  accent: z.enum(walletAccents).default("green"),
});
export const WalletView = WalletInput.extend({
  id: z.uuid(),
  target: Money.nullable(),
  balance: Money,
  /** Everything splits have put in, and everything the member has moved back to their salary. */
  received: Money,
  movedBack: Money,
  createdAt: z.iso.datetime(),
});
export type WalletView = z.infer<typeof WalletView>;

export const BankView = z.object({ code: z.string(), name: z.string() });
export type BankView = z.infer<typeof BankView>;

export const BankAccountInput = z.object({
  bankCode: z.string().min(1).max(20),
  accountNumber: z.string().regex(/^\d{10}$/, "Enter the 10 digits of the account number."),
});
export const ResolvedAccount = z.object({
  accountName: z.string(),
  bankName: z.string(),
  /** Send it back when saving within 15 minutes, and the account isn't looked up a second time. */
  lookupToken: z.string(),
});
export type ResolvedAccount = z.infer<typeof ResolvedAccount>;

export const BeneficiaryInput = BankAccountInput.extend({
  category: z.enum(destinationCategories),
  narration: z.string().trim().max(100, "Use 100 characters or fewer.").nullable().default(null),
  /** From the lookup the member just confirmed. Saves one lookup; without it, the account is looked up again. */
  lookupToken: z.string().max(400).optional(),
});
export const BeneficiaryView = BeneficiaryInput.omit({ lookupToken: true }).extend({
  id: z.uuid(),
  /** The account name the bank returned. */
  name: z.string(),
  bankName: z.string(),
  createdAt: z.iso.datetime(),
});
export type BeneficiaryView = z.infer<typeof BeneficiaryView>;

const Allocation = z.union([
  z.strictObject({ money: PositiveMoney }),
  z.strictObject({
    basisPoints: z.number().int().min(1).max(10_000, "A percentage can't be more than 100%."),
  }),
]);
const priority = z.number().int().min(1).max(10);
export const SplitRuleInput = z.object({
  name: name(60),
  destination: z.object({ type: z.enum(["wallet", "beneficiary"]), id: z.uuid() }),
  allocation: Allocation,
  priority,
  status: z.enum(["draft", "active"]).default("active"),
});
export const SplitRulePatch = z
  .object({ name: name(60), allocation: Allocation, priority, status: z.enum(["active", "paused"]) })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one change.");
export const SplitRuleView = z.object({
  id: z.uuid(),
  name: z.string(),
  destination: z.object({ type: z.enum(["wallet", "beneficiary"]), id: z.uuid(), name: z.string() }),
  allocation: z.union([z.object({ money: Money }), z.object({ basisPoints: z.number().int() })]),
  priority: z.number().int(),
  status: z.enum(["draft", "active", "paused"]),
  /** What this rule has paid out since the 1st of the month. */
  allocatedThisMonth: Money,
  createdAt: z.iso.datetime(),
});
export type SplitRuleView = z.infer<typeof SplitRuleView>;

export const CardView = z.object({
  brand: z.literal("mastercard"),
  cardholderName: z.string(),
  last4: z.string(),
  expiryMonth: z.number().int(),
  expiryYear: z.number().int(),
  /** true for a test card, which can't pay for anything. */
  test: z.boolean(),
});
export type CardView = z.infer<typeof CardView>;
export const CardNumber = z.object({ number: z.string() });
