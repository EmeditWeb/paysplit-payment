import { AuthPreview } from "@/screens/auth";
import { type Query, status } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <AuthPreview flow={"forgot-password"} status={status(query)} />;
}
