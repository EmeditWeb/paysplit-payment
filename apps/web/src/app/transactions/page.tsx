import { LedgerPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <LedgerPreview status={status(await searchParams)} />;
}
