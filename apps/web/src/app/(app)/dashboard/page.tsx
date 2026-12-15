import type { Metadata } from "next";
import { cookies } from "next/headers";
import { dashboardData, loadKyc, loadMember, loadMoney, loadSplit } from "@/live/account";
import { LiveUnavailable } from "@/live/unavailable";
import { LiveDashboard } from "@/live/views";
import { balanceHiddenCookie } from "@/screens/balance-cookie";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "View salary balances, wallet activity, and upcoming splits.",
};

export default async function Page() {
  const [member, kyc, split, money, jar] = await Promise.all([
    loadMember(),
    loadKyc(),
    loadSplit(),
    loadMoney(),
    cookies(),
  ]);
  // Never show a zero balance because something failed to load.
  if (!split || !money) return <LiveUnavailable title="Dashboard" active="/dashboard" />;
  const { setup } = split;
  return (
    <LiveDashboard
      data={{
        ...dashboardData(member, kyc, split, money),
        balanceHidden: jar.get(balanceHiddenCookie)?.value === "1",
      }}
      runNow={money.summary.runNow}
      verified={kyc?.status === "approved"}
      // Only offered in test mode, to verified members, and only once there are rules to run.
      testSalary={!!setup.testAccount && setup.nextStep === "complete" && kyc?.status === "approved"}
    />
  );
}
