import { OverviewPreview } from "@/screens/preview";
import { type Query, status } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <OverviewPreview status={status(await searchParams)} />;
}
