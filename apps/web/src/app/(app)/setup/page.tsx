import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadMember, newMemberDashboard } from "@/live/account";
import { LiveSetup } from "@/live/views";
import { pick, type Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Salary Split Setup",
  description: "Set up your salary source, wallets, beneficiaries, and the first split rule.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const [member, query] = await Promise.all([loadMember(), searchParams]);
  if (member.onboarding === "kyc") redirect("/kyc");
  if (member.onboarding === "verified") redirect("/dashboard");
  return (
    <LiveSetup
      dashboard={newMemberDashboard(member)}
      initial={pick(query, "step", ["income", "bank", "card", "wallet", "recipient", "rule"], "income")}
    />
  );
}
