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

/**
 * The parts of an account a member can leave unfinished, in the order they are usually done. Staff see the label; the
 * member gets the title and body in their bell, and pressing it opens the link.
 */
export const setupSteps = {
  photo: {
    label: "Profile photo",
    title: "Add your profile photo",
    body: "A photo helps people recognise your account.",
    link: "/settings?section=photo",
  },
  username: {
    label: "Username",
    title: "Choose your username",
    body: "Other PaySplit members can use it to send you money.",
    link: "/settings?section=username",
  },
  kyc: {
    label: "Identity verification",
    title: "Verify your identity",
    body: "You need this to get a salary account and move money.",
    link: "/kyc",
  },
  salary: {
    label: "Salary details",
    title: "Add your salary details",
    body: "Tell us your employer, monthly salary and payday.",
    link: "/settings?tab=salary",
  },
  wallet: {
    label: "Wallet",
    title: "Create your first wallet",
    body: "Wallets hold the money your split rules set aside.",
    link: "/destinations?action=wallet",
  },
  beneficiary: {
    label: "Beneficiary",
    title: "Add your first beneficiary",
    body: "Save a bank account your salary can be sent to.",
    link: "/destinations?action=beneficiary",
  },
  rule: {
    label: "Split rule",
    title: "Create your first split rule",
    body: "Choose how your salary is shared when it arrives.",
    link: "/split-rules?action=create",
  },
} as const;
export type SetupStep = keyof typeof setupSteps;
const SetupStep = z.enum(Object.keys(setupSteps) as [SetupStep, ...SetupStep[]]);

export const ReminderInput = z.object({ steps: z.array(SetupStep).min(1, "Choose at least one step.") });
/** The steps the member was reminded of. Any they were already reminded of and haven't opened are left out. */
export const ReminderResult = z.object({ sent: z.array(SetupStep) });
export type ReminderResult = z.infer<typeof ReminderResult>;

/** The pages a message to all users can open. Staff choose one by name, so a message can never carry a link of its own. */
export const announcementPages = {
  dashboard: { label: "Dashboard", link: "/dashboard" },
  transactions: { label: "Transactions", link: "/transactions" },
  wallets: { label: "Wallets", link: "/destinations" },
  beneficiaries: { label: "Beneficiaries", link: "/destinations?tab=beneficiaries" },
  rules: { label: "Split rules", link: "/split-rules" },
  username: { label: "Username", link: "/settings?section=username" },
  salary: { label: "Salary details", link: "/settings?tab=salary" },
  security: { label: "Security settings", link: "/settings?tab=security" },
} as const;
export type AnnouncementPage = keyof typeof announcementPages;

export const AnnouncementInput = z.object({
  title: z.string().trim().min(3, "Write a short title.").max(80, "Use 80 characters or fewer."),
  body: z.string().trim().min(5, "Write the message.").max(300, "Use 300 characters or fewer."),
  page: z.enum(Object.keys(announcementPages) as [AnnouncementPage, ...AnnouncementPage[]]),
  /** Made once per message, so a double press or a retry can't send it twice. */
  key: z.uuid(),
});
export type AnnouncementInput = z.infer<typeof AnnouncementInput>;
export const AnnouncementResult = z.object({ sentTo: z.number().int() });
export type AnnouncementResult = z.infer<typeof AnnouncementResult>;

export const AdminMemberDetail = z.object({
  member: AdminMember,
  /** Parts of the account the member hasn't finished. */
  unfinished: z.array(SetupStep),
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

/** The activity log's sections. */
export const logCategories = ["auth", "activity", "staff", "navigation", "system"] as const;
export const logActions = [
  "kyc_approved",
  "kyc_rejected",
  "kyc_retry_asked",
  "kyc_review_needed",
  "test_salary_started",
  "reminder_sent",
  "announcement_sent",
  "sign_up",
  "sign_in",
  "sign_out",
  "security_change",
  "salary_received",
  "run_now",
  "transfer_sent",
  "wallet_move",
  "setup_change",
  "page_visit",
  "server_error",
  "provider_down",
  "daily_check",
  "webhook_refused",
  "email_failed",
] as const;

export const AuditEntry = z.object({
  id: z.uuid(),
  /** Who did it: a staff member, the member themself, or PaySplit for system events. */
  actor: z.string(),
  category: z.enum(logCategories),
  level: z.enum(["info", "warning", "error"]),
  action: z.enum(logActions),
  /** Empty for system events. */
  member: z.object({ id: z.string(), name: z.string() }).nullable(),
  detail: z.string().nullable(),
  /** Sign-ins only: browser and device type, and approximate city. Never an IP address. */
  device: z.string().nullable(),
  city: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const AuditLogQuery = ListQuery.extend({
  category: z.enum(logCategories).optional(),
  member: z.string().min(1).max(64).optional(),
});

export const AuditLog = z.object({
  data: z.array(AuditEntry),
  nextCursor: z.string().nullable(),
  /** Entries in each section over the last 90 days. */
  counts: z.record(z.enum(logCategories), z.number().int()),
});
export type AuditLog = z.infer<typeof AuditLog>;
export type AuditEntry = z.infer<typeof AuditEntry>;
