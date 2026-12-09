import type { Metadata } from "next";
import { LiveTransactions } from "@/live/views";

export const metadata: Metadata = {
  title: "Transactions",
  description: "Review and export PaySplit transaction and split history.",
};

export default function Page() {
  return <LiveTransactions />;
}
