import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadBanks, loadMember, loadSplit, loadTransactions } from "@/live/account";
import { LiveDestinationDetail } from "@/live/split-views";
import { LiveUnavailable } from "@/live/unavailable";

export const metadata: Metadata = {
  title: "Wallet Details",
  description: "View wallet balances, savings progress, and related transactions.",
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const member = await loadMember();
  if (member.onboarding === "kyc") redirect("/kyc");
  const { id } = await params;
  const [split, banks, transactions] = await Promise.all([
    loadSplit(),
    loadBanks(),
    loadTransactions(`?destinationId=${encodeURIComponent(id)}`),
  ]);
  if (!split) return <LiveUnavailable title="Wallet Details" active="/destinations" />;
  // Only the member's own wallets are ever loaded, so anyone else's id is unknown here.
  const wallet = split.wallets.find((item) => item.id === id);
  if (!wallet) notFound();
  return (
    <LiveDestinationDetail
      data={split}
      banks={banks}
      transactions={transactions ?? { data: [], nextCursor: null }}
      wallet={wallet}
    />
  );
}
