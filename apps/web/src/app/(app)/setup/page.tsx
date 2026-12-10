import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { dashboardData, loadBanks, loadKyc, loadMember, loadSplit } from "@/live/account";
import { LiveSetup } from "@/live/split-views";
import { LiveUnavailable } from "@/live/unavailable";

export const metadata: Metadata = {
  title: "Salary Split Setup",
  description: "Set up your salary source, wallets, beneficiaries, and the first split rule.",
};

export default async function Page() {
  const member = await loadMember();
  if (member.onboarding === "kyc") redirect("/kyc");
  const [kyc, split, banks] = await Promise.all([loadKyc(), loadSplit(), loadBanks()]);
  if (!split) return <LiveUnavailable title="Salary Split Setup" />;
  return <LiveSetup data={split} banks={banks} dashboard={dashboardData(member, kyc, split)} />;
}
