import { z } from "zod";

export const KycStatus = z.enum([
  "not_started",
  "in_progress",
  "pending_review",
  "action_required",
  "approved",
  "rejected",
  "reverification_required",
]);

/** The screen the member should see next. */
export const KycNextStep = z.enum(["profile", "identity", "selfie", "review", "approved", "rejected"]);

export const SalaryAccountView = z.object({
  accountNumber: z.string(),
  bankName: z.string(),
  accountName: z.string(),
  provider: z.enum(["flutterwave", "simulated"]),
});
export type SalaryAccountView = z.infer<typeof SalaryAccountView>;

export const KycState = z.object({
  status: KycStatus,
  nextStep: KycNextStep,
  method: z.enum(["bvn", "nin"]).nullable(),
  /** e.g. 222****2222. The full number never leaves the server. */
  maskedIdNumber: z.string().nullable(),
  /** What the member needs to do, or why a person is reviewing. Safe to show. */
  reason: z.string().nullable(),
  country: z.string().nullable(),
  /** e.g. ••••••••90 */
  maskedPhone: z.string().nullable(),
  /** null until approved, and briefly after approval while the account is being created. */
  salaryAccount: SalaryAccountView.nullable(),
  /** true in the identity sandbox, where names on test IDs are made up and are recorded but not enforced. */
  sandbox: z.boolean(),
});
export type KycState = z.infer<typeof KycState>;

export const KycProfileInput = z.object({
  country: z.string().length(2).toUpperCase(),
  phoneNumber: z.string().min(7).max(20),
});

export const KycIdentityInput = z.object({
  method: z.enum(["bvn", "nin"]),
  number: z.string().regex(/^\d{11}$/, "Enter the 11 digits of your number."),
});

export const selfieLimits = {
  maxUploadBytes: 4 * 1024 * 1024,
  contentTypes: ["image/jpeg", "image/png", "image/webp"],
} as const;
