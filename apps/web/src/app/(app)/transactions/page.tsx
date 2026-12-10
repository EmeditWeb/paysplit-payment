import type { Metadata } from "next";
import { loadMember, loadTransactions } from "@/live/account";
import { LiveUnavailable } from "@/live/unavailable";
import { LiveTransactions } from "@/live/views";

export const metadata: Metadata = {
  title: "Transactions",
  description: "Review and export PaySplit transaction and split history.",
};

export default async function Page() {
  const member = await loadMember();
  if (member.onboarding === "kyc") return <LiveTransactions initial={{ data: [], nextCursor: null }} />;
  const initial = await loadTransactions();
  if (!initial) return <LiveUnavailable title="Transactions" active="/transactions" />;
  return <LiveTransactions initial={initial} />;
}
