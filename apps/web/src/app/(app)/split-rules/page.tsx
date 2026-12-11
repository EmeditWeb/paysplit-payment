import type { Metadata } from "next";
import { loadSplit, loadSummary } from "@/live/account";
import { LiveRules } from "@/live/split-views";
import { LiveUnavailable } from "@/live/unavailable";
import type { Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Split Rules",
  description: "Set and manage rules for distributing incoming salary.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const [split, summary, query] = await Promise.all([loadSplit(), loadSummary(), searchParams]);
  if (!split || !summary) return <LiveUnavailable title="Split Rules" active="/split-rules" />;
  const { type, destination } = query;
  return (
    <LiveRules
      data={split}
      runNow={summary.runNow}
      create={query.action === "create"}
      destination={
        (type === "wallet" || type === "beneficiary") && typeof destination === "string"
          ? { type, id: destination }
          : undefined
      }
    />
  );
}
