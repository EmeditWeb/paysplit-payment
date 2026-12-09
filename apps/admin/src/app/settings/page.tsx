import type { Metadata } from "next";
import { SettingsPreview } from "@/screens/preview";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your PaySplit administrator profile and security.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <SettingsPreview status={status(await searchParams)} />;
}
