import { greeting } from "@paysplit/ui";
import type { Metadata } from "next";
import { requireStaff } from "@/auth/staff";
import { listMembers } from "@/live/members";
import { LiveOverview } from "@/live/views";

export const metadata: Metadata = {
  title: "Overview",
  description: "View PaySplit employee and salary activity.",
};

export default async function Page() {
  const [{ user }, { members, summary }] = await Promise.all([requireStaff(), listMembers()]);
  return (
    <LiveOverview
      greeting={greeting()}
      name={user.firstName ?? "there"}
      createdAt={new Date().toISOString()}
      summary={summary}
      members={members}
    />
  );
}
