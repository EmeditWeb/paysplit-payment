import type { Metadata } from "next";
import { AnalyticsPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Salary Analytics",
  description: "Review salary allocation, cash flow, and split performance.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <AnalyticsPreview status={status(await searchParams)} />;
}
