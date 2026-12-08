import { UsersPreview } from "@/screens/preview";
import { type Query, status } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <UsersPreview status={status(query)} pay={query.action === "pay"} />;
}
