import { AnalyticsPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <AnalyticsPreview status={status(await searchParams)} />;
}
