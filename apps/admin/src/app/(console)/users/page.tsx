import { can } from "@paysplit/contracts";
import type { Metadata } from "next";
import { requireStaff } from "@/auth/staff";
import { listMembers } from "@/live/members";
import { LiveUsers } from "@/live/views";

export const metadata: Metadata = {
  title: "Manage Users",
  description: "Review employee accounts, verification, and salary activity.",
};

export default async function Page() {
  const [{ role }, { members, summary }] = await Promise.all([requireStaff("users:read"), listMembers()]);
  return <LiveUsers members={members} summary={summary} canPay={can(role, "pay-ins:create")} />;
}
