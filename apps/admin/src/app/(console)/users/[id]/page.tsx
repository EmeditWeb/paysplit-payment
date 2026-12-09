import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/auth/staff";
import { findMember } from "@/live/members";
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
  await requireStaff("users:read");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const user = await findMember(id);
  if (!user) notFound();
  return (
    <LiveUserDetail
      user={user}
      initial={pick(query, "tab", ["activity", "rules", "wallets", "beneficiaries", "details"], "activity")}
    />
  );
}
