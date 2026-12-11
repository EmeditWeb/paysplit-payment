import type { Metadata } from "next";
import { dashboardData, loadKyc, loadMember, loadMoney, loadSplit } from "@/live/account";
import { LiveUnavailable } from "@/live/unavailable";
import { LiveAnalytics } from "@/live/views";

export const metadata: Metadata = {
  title: "Salary Analytics",
  description: "Review salary allocation, cash flow, and split performance.",
};

export default async function Page() {
  const [member, kyc, split, money] = await Promise.all([loadMember(), loadKyc(), loadSplit(), loadMoney()]);
  // Never show a zero balance because something failed to load.
  if (!split || !money) return <LiveUnavailable title="Analytics" active="/analytics" />;
  return <LiveAnalytics data={dashboardData(member, kyc, split, money)} />;
}
