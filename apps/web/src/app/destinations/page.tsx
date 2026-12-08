import { DestinationsPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const action = query.action === "wallet" || query.action === "beneficiary" ? query.action : null;
  return (
    <DestinationsPreview
      status={status(query)}
      initialTab={query.tab === "beneficiaries" || action === "beneficiary" ? "beneficiaries" : "wallets"}
      initialDialog={action}
    />
  );
}
