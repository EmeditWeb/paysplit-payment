import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { wallets } from "@/screens/fixtures";
import { DestinationsPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Wallet Details",
  description: "View wallet balances, savings progress, and related transactions.",
};

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!wallets.some((item) => item.id === id)) notFound();
  return (
    <DestinationsPreview
      id={id}
      status={status(query)}
      initialTab="wallets"
      initialDialog={query.action === "edit" ? "edit" : query.action === "move" ? "move" : null}
    />
  );
}
