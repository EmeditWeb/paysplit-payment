import type { Metadata } from "next";
import { DashboardPreview } from "@/screens/previews";
import { pick, type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Dashboard",
  description: "View salary balances, wallet activity, and upcoming splits.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <DashboardPreview
      status={status(query)}
      variant={pick(
        query,
        "variant",
        ["default", "profile", "notifications", "signOut", "onboarding", "kyc", "setup"],
        "default",
      )}
    />
  );
}
