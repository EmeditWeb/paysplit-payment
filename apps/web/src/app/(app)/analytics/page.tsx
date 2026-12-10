import type { Metadata } from "next";
import { dashboardData, loadKyc, loadMember, loadMoney, loadSplit } from "@/live/account";
import { LiveUnavailable } from "@/live/unavailable";
import { LiveAnalytics } from "@/live/views";

export const metadata: Metadata = {
  title: "Salary Analytics",
  description: "Review salary allocation, cash flow, and split performance.",
};

export default async function Page() {
  const member = await loadMember();
  const verified = member.onboarding !== "kyc";
  const [kyc, split, money] = await Promise.all([
    loadKyc(),
    verified ? loadSplit() : null,
    verified ? loadMoney() : null,
  ]);
  // Never show a zero balance because something failed to load.
  if (verified && !(split && money)) return <LiveUnavailable title="Analytics" active="/analytics" />;
  const data = dashboardData(member, kyc, split, money);
  if (money) {
    data.cashFlow = money.summary.cashFlow.map(({ month, wallet, beneficiary }, index) => ({
      label: data.cashFlow[index]?.label ?? month,
      month,
      wallet,
      beneficiary,
    }));
  }
  return <LiveAnalytics data={data} />;
}
