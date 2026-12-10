import type { AdminMember, AdminMemberDetail, TransactionView } from "@paysplit/contracts";

export type Verification = "verified" | "in review" | "unverified";
/** What the badge says. */
export const verificationOf = (status: AdminMember["kycStatus"]): Verification =>
  status === "approved" ? "verified" : status === "pending_review" ? "in review" : "unverified";
export type Kyc = AdminMemberDetail["kyc"];
export type Activity = TransactionView;
