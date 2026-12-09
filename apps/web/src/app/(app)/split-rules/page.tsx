import { canTransact } from "@paysplit/contracts";
import type { Metadata } from "next";
import { loadMember } from "@/live/account";
import { LiveRules } from "@/live/views";
import type { Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Split Rules",
  description: "Set and manage rules for distributing incoming salary.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const [member, query] = await Promise.all([loadMember(), searchParams]);
  // A direct ?action=create link must not open the form the buttons keep locked.
  return <LiveRules create={canTransact(member.onboarding) && query.action === "create"} />;
}
