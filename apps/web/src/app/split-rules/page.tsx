import { RulesPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <RulesPreview status={status(query)} create={query.action === "create"} />;
}
