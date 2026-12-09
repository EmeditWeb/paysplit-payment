import type { Metadata } from "next";
import { OverviewPreview } from "@/screens/preview";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Overview",
  description: "View PaySplit employee and salary activity.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <OverviewPreview status={status(await searchParams)} />;
}
