import type { Metadata } from "next";
import { SettingsPreview } from "@/screens/previews";
import { pick, type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Profile and Settings",
  description: "Manage your profile, security, notifications, and salary details.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <SettingsPreview
      status={status(query)}
      initial={pick(query, "tab", ["profile", "security", "notifications", "devices", "salary"], "profile")}
    />
  );
}
