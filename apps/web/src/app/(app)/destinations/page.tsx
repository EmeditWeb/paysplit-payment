import { canTransact } from "@paysplit/contracts";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadBanks, loadMember, loadSplit, loadTransactions } from "@/live/account";
import { LiveDestinations } from "@/live/split-views";
import { LiveUnavailable } from "@/live/unavailable";
import type { Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Destinations",
  description: "Manage PaySplit savings wallets and beneficiary bank accounts.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const member = await loadMember();
  if (member.onboarding === "kyc") redirect("/kyc");
  const [split, banks, transactions, query] = await Promise.all([
    loadSplit(),
    loadBanks(),
    loadTransactions("?type=wallet"),
    searchParams,
  ]);
  if (!split || !transactions) return <LiveUnavailable title="Destinations" active="/destinations" />;
  // A direct ?action= link must not open a form the buttons keep locked.
  const allowed = canTransact(member.onboarding);
  const action =
    allowed && (query.action === "wallet" || query.action === "beneficiary") ? query.action : null;
  return (
    <LiveDestinations
      data={split}
      banks={banks}
      transactions={transactions}
      initialTab={query.tab === "beneficiaries" || action === "beneficiary" ? "beneficiaries" : "wallets"}
      initialDialog={action}
    />
  );
}
