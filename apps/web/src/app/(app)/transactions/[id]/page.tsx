import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadTransaction, loadTransactions } from "@/live/account";
import { LiveUnavailable } from "@/live/unavailable";
import { LiveReceipt } from "@/live/views";

export const metadata: Metadata = {
  title: "Transaction Receipt",
  description: "View the amount, destination, and reference for a transaction.",
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The API only finds the member's own transactions, so anyone else's id is unknown here.
  const [transaction, transactions] = await Promise.all([loadTransaction(id), loadTransactions()]);
  if (!transactions) return <LiveUnavailable title="Transactions" active="/transactions" />;
  if (!transaction) notFound();
  return <LiveReceipt transaction={transaction} transactions={transactions} />;
}
