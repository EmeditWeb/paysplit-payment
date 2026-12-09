import { canTransact } from "@paysplit/contracts";
import type { Metadata } from "next";
import { loadMember } from "@/live/account";
import { LiveDestinations } from "@/live/views";
import type { Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Destinations",
  description: "Manage PaySplit savings wallets and beneficiary bank accounts.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const [member, query] = await Promise.all([loadMember(), searchParams]);
  // A direct ?action= link must not open a form the buttons keep locked.
  const allowed = canTransact(member.onboarding);
  const action =
    allowed && (query.action === "wallet" || query.action === "beneficiary") ? query.action : null;
  return (
    <LiveDestinations
      initialTab={query.tab === "beneficiaries" || action === "beneficiary" ? "beneficiaries" : "wallets"}
      initialDialog={action}
    />
  );
}
