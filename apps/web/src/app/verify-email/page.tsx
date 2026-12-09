import type { Metadata } from "next";
import { AuthPreview } from "@/screens/auth";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Verify Email",
  description: "Verify your email address to continue setting up PaySplit.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <AuthPreview flow={query.welcome === "1" ? "welcome" : "verify-email"} status={status(query)} />;
}
