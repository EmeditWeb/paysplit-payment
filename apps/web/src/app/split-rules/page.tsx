import type { Metadata } from "next";
import { RulesPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Split Rules",
  description: "Set and manage rules for distributing incoming salary.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <RulesPreview status={status(query)} create={query.action === "create"} />;
}
