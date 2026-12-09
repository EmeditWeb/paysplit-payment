import type { Metadata } from "next";
import { LiveRules } from "@/live/views";
import type { Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Split Rules",
  description: "Set and manage rules for distributing incoming salary.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <LiveRules create={(await searchParams).action === "create"} />;
}
