import { can } from "@paysplit/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/auth/staff";
import { loadMember } from "@/live/members";
import { LiveUserDetail } from "@/live/views";
import { pick, type Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "User Details",
  description: "Review an employee account, verification, and financial activity.",
};

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const { role } = await requireStaff("users:read");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const detail = await loadMember(id);
  if (!detail) notFound();
  return (
    <LiveUserDetail
      detail={detail}
      canPay={can(role, "pay-ins:create")}
      canReview={can(role, "kyc:review")}
      canRemind={can(role, "reminders:send")}
      initial={pick(query, "tab", ["activity", "rules", "wallets", "beneficiaries", "details"], "activity")}
    />
  );
}
