import type { Metadata } from "next";
import { loadMember, newMemberDashboard } from "@/live/account";
import { LiveAnalytics } from "@/live/views";

export const metadata: Metadata = {
  title: "Salary Analytics",
  description: "Review salary allocation, cash flow, and split performance.",
};

export default async function Page() {
  return <LiveAnalytics data={newMemberDashboard(await loadMember())} />;
}
