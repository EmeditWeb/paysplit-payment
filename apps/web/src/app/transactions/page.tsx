import type { Metadata } from "next";
import { LedgerPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Transactions",
  description: "Review and export PaySplit transaction and split history.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <LedgerPreview status={status(await searchParams)} />;
}
