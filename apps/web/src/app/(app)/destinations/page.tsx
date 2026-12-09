import type { Metadata } from "next";
import { LiveDestinations } from "@/live/views";
import type { Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Destinations",
  description: "Manage PaySplit savings wallets and beneficiary bank accounts.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const action = query.action === "wallet" || query.action === "beneficiary" ? query.action : null;
  return (
    <LiveDestinations
      initialTab={query.tab === "beneficiaries" || action === "beneficiary" ? "beneficiaries" : "wallets"}
      initialDialog={action}
    />
  );
}
