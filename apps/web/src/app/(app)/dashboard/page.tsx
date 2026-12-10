import type { Metadata } from "next";
import { dashboardData, loadKyc, loadMember, loadMoney, loadSplit } from "@/live/account";
import { LiveUnavailable } from "@/live/unavailable";
import { LiveDashboard } from "@/live/views";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "View salary balances, wallet activity, and upcoming splits.",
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
  if (verified && !(split && money)) return <LiveUnavailable title="Dashboard" active="/dashboard" />;
  const data = dashboardData(member, kyc, split, money);
  if (money) {
    data.cashFlow = money.summary.cashFlow.map(({ month, wallet, beneficiary }, index) => ({
      label: data.cashFlow[index]?.label ?? month,
      month,
      wallet,
      beneficiary,
    }));
  }
  const setup = split?.setup;
  return (
    <LiveDashboard
      data={data}
      // Only offered in test mode, and only once there are rules to run.
      testSalary={
        setup?.testAccount && setup.nextStep === "complete" ? setup.salarySource?.monthlySalary : undefined
      }
    />
  );
}
