import { can } from "@paysplit/contracts";
import type { Metadata } from "next";
import { requireStaff } from "@/auth/staff";
import { loadMembers, loadSummary } from "@/live/members";
import { LiveUsers } from "@/live/views";
import { pick, type Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Manage Users",
  description: "Review employee accounts, verification, and salary activity.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const [{ role }, query] = await Promise.all([requireStaff("users:read"), searchParams]);
  const filter = pick(query, "status", ["all", "verified", "unverified", "review"], "all");
  const search = typeof query.search === "string" ? query.search.trim().slice(0, 100) : "";
  const [members, summary] = await Promise.all([
    loadMembers(new URLSearchParams({ status: filter, ...(search ? { search } : {}) })),
    loadSummary(),
  ]);
  return (
    <LiveUsers
      members={members}
      summary={summary}
      canPay={can(role, "pay-ins:create")}
      canMessage={can(role, "announcements:send")}
      filter={filter}
      search={search}
    />
  );
}
