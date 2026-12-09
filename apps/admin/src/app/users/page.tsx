import type { Metadata } from "next";
import { UsersPreview } from "@/screens/preview";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Manage Users",
  description: "Review employee accounts, verification, and salary activity.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <UsersPreview status={status(query)} pay={query.action === "pay"} />;
}
