import { logCategories } from "@paysplit/contracts";
import type { Metadata } from "next";
import { requireStaff } from "@/auth/staff";
import { loadAuditLog } from "@/live/members";
import { LiveAuditLog } from "@/live/views";

export const metadata: Metadata = {
  title: "Activity log",
  description: "Sign-ins, member activity, staff actions, page visits and system events.",
};

type Query = { section?: string | string[]; member?: string | string[] };
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  await requireStaff("audit-log:read");
  const query = await searchParams;
  const asked = one(query.section);
  const section = (logCategories as readonly string[]).includes(asked ?? "") ? asked : undefined;
  const member = one(query.member)?.slice(0, 64) || undefined;
  return <LiveAuditLog first={await loadAuditLog({ section, member })} section={section} member={member} />;
}
