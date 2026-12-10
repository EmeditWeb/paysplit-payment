import type { Metadata } from "next";
import { requireStaff } from "@/auth/staff";
import { loadAuditLog } from "@/live/members";
import { LiveAuditLog } from "@/live/views";

export const metadata: Metadata = {
  title: "Audit Log",
  description: "What staff did, to whom and when.",
};

export default async function Page() {
  await requireStaff("audit-log:read");
  return <LiveAuditLog first={await loadAuditLog()} />;
}
