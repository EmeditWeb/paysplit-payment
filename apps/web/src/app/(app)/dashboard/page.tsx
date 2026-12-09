import type { Metadata } from "next";
import { loadMember, newMemberDashboard } from "@/live/account";
import { LiveDashboard } from "@/live/views";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "View salary balances, wallet activity, and upcoming splits.",
};

export default async function Page() {
  return <LiveDashboard data={newMemberDashboard(await loadMember())} />;
}
