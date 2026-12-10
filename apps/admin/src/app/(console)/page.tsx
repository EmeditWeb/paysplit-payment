import { greeting } from "@paysplit/ui";
import type { Metadata } from "next";
import { requireStaff } from "@/auth/staff";
import { loadMembers, loadSalaries, loadSummary } from "@/live/members";
import { AdminOverview } from "@/screens/admin";

export const metadata: Metadata = {
  title: "Overview",
  description: "View PaySplit employee and salary activity.",
};

export default async function Page() {
  const { user } = await requireStaff("users:read");
  const [summary, users, salaries] = await Promise.all([
    loadSummary(),
    loadMembers(new URLSearchParams({ limit: "10" })),
    loadSalaries(10),
  ]);
  return (
    <AdminOverview
      greeting={greeting()}
      name={user.firstName ?? "there"}
      createdAt={new Date().toISOString()}
      summary={summary}
      users={{ ...users, nextCursor: null }}
      salaries={{ ...salaries, nextCursor: null }}
    />
  );
}
