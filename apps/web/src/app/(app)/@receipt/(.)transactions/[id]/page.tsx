import { loadTransaction } from "@/live/account";
import { LiveReceiptOverlay } from "@/live/views";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const transaction = await loadTransaction(id);
  return (
    <LiveReceiptOverlay
      id={id}
      transaction={transaction ?? undefined}
      message="We couldn't load this receipt. Please try again."
    />
  );
}
