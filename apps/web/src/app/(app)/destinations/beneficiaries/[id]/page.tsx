import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadBanks, loadMember, loadSplit, loadTransactions } from "@/live/account";
import { LiveDestinationDetail } from "@/live/split-views";
import { LiveUnavailable } from "@/live/unavailable";

export const metadata: Metadata = {
  title: "Beneficiary Details",
  description: "View beneficiary account information and transfer history.",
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
  if (!split) return <LiveUnavailable title="Beneficiary Details" active="/destinations" />;
  // Only the member's own beneficiaries are ever loaded, so anyone else's id is unknown here.
  const beneficiary = split.beneficiaries.find((item) => item.id === id);
  if (!beneficiary) notFound();
  return (
    <LiveDestinationDetail
      data={split}
      banks={banks}
      transactions={transactions ?? { data: [], nextCursor: null }}
      beneficiary={beneficiary}
    />
  );
}
