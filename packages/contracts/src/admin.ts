import { z } from "zod";
import { ListQuery, Money } from "./common.js";
import { MoneySummary, TransactionView } from "./money.js";
import { SplitRuleView, WalletView } from "./split.js";

/** What the staff app sees. Account, phone and ID numbers are always masked. */

export const AdminSummary = z.object({
  total: z.number().int(),
  verified: z.number().int(),
  /** Waiting for a person to decide. */
  inReview: z.number().int(),
  /** Every confirmed salary, added up. */
  salaryReceived: Money,
});
export type AdminSummary = z.infer<typeof AdminSummary>;

export const AdminMember = z.object({
  id: z.string(),
  accountId: z.string(),
  username: z.string().nullable(),
  name: z.string(),
  email: z.string(),
  country: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  kycStatus: z.enum([
    "not_started",
    "in_progress",
    "pending_review",
    "action_required",
    "approved",
    "rejected",
    "reverification_required",
  ]),
  payday: z.number().int().nullable(),
  expectedSalary: Money.nullable(),
  salaryReceived: Money,
  salaryAccount: z.object({ bankName: z.string(), lastFour: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
});
export type AdminMember = z.infer<typeof AdminMember>;

export const AdminMemberQuery = ListQuery.extend({
  /** Matches name, email, username or account ID. */
  search: z.string().trim().max(100).optional(),
  status: z.enum(["all", "verified", "unverified", "review"]).default("all"),
});

export const AdminMemberDetail = z.object({
  member: AdminMember,
  kyc: z
    .object({
      method: z.enum(["bvn", "nin"]),
      maskedIdNumber: z.string(),
      /** null when the provider can't check names (sandbox). */
      nameMatched: z.boolean().nullable(),
      faceAttempts: z.number().int(),
      /** The weakest match between a face check frame and the ID photo, 0 to 100. */
      faceMatch: z.number().nullable(),
      reason: z.string().nullable(),
      decidedAt: z.iso.datetime().nullable(),
    })
    .nullable(),
  maskedPhone: z.string().nullable(),
  wallets: z.array(WalletView),
  beneficiaries: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      bankName: z.string(),
      lastFour: z.string(),
      category: z.string(),
    }),
  ),
  rules: z.array(SplitRuleView),
  /** The newest 20. */
  transactions: z.array(TransactionView),
});
export type AdminMemberDetail = z.infer<typeof AdminMemberDetail>;

const reason = z
  .string()
  .trim()
  .min(5, "Write a short reason. The member will see it.")
  .max(300, "Use 300 characters or fewer.");
export const KycDecision = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("approve") }),
  z.object({ decision: z.literal("retry"), reason }),
  z.object({ decision: z.literal("reject"), reason }),
]);
export type KycDecision = z.infer<typeof KycDecision>;

export const AdminTestSalaryResult = z.object({
  status: z.enum(["arrived", "on_its_way"]),
  /** How it was split, once it arrived. */
  split: MoneySummary.shape.latest,
});
export type AdminTestSalaryResult = z.infer<typeof AdminTestSalaryResult>;

export const AdminSalary = z.object({
  id: z.uuid(),
  reference: z.string(),
  member: z.object({ id: z.string(), name: z.string() }),
  money: Money,
  /** What its automatic split did. null when the member had no rules to run. */
  split: z
    .object({
      status: z.enum(["pending", "successful", "partially_completed", "failed"]),
      allocated: Money,
    })
    .nullable(),
  receivedAt: z.iso.datetime(),
});
export type AdminSalary = z.infer<typeof AdminSalary>;

export const AuditEntry = z.object({
  id: z.uuid(),
  actor: z.string(),
  action: z.enum(["kyc_approved", "kyc_rejected", "kyc_retry_asked", "test_salary_started"]),
  member: z.object({ id: z.string(), name: z.string() }),
  detail: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type AuditEntry = z.infer<typeof AuditEntry>;
