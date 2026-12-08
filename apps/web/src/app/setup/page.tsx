import { SetupPreview } from "@/screens/previews";
import { pick, type Query, status } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <SetupPreview
      status={status(query)}
      initial={pick(
        query,
        "step",
        ["income", "bank", "card", "wallet", "recipient", "rule", "complete"],
        "income",
      )}
    />
  );
}
