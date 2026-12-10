import { canTransact } from "@paysplit/contracts";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadMember, loadSplit, loadSummary } from "@/live/account";
import { LiveRules } from "@/live/split-views";
import { LiveUnavailable } from "@/live/unavailable";
import type { Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Split Rules",
  description: "Set and manage rules for distributing incoming salary.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const member = await loadMember();
  if (member.onboarding === "kyc") redirect("/kyc");
  const [split, summary, query] = await Promise.all([loadSplit(), loadSummary(), searchParams]);
  if (!split || !summary) return <LiveUnavailable title="Split Rules" active="/split-rules" />;
  const { type, destination } = query;
  return (
    <LiveRules
      data={split}
      runNow={summary.runNow}
      // A direct ?action=create link must not open the form the buttons keep locked.
      create={canTransact(member.onboarding) && query.action === "create"}
      destination={
        (type === "wallet" || type === "beneficiary") && typeof destination === "string"
          ? { type, id: destination }
          : undefined
      }
    />
  );
}
