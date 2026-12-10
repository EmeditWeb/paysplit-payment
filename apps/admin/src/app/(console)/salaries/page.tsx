import type { Metadata } from "next";
import { requireStaff } from "@/auth/staff";
import { loadSalaries } from "@/live/members";
import { LiveSalaries } from "@/live/views";

export const metadata: Metadata = {
  title: "Salaries",
  description: "Every confirmed salary and how it was split.",
};

export default async function Page() {
  await requireStaff("split-runs:read");
  return <LiveSalaries first={await loadSalaries(50)} />;
}
