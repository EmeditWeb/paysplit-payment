import type { Metadata } from "next";
import { KycPreview } from "@/screens/previews";
import { pick, type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Identity Verification",
  description: "Complete PaySplit identity verification.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <KycPreview
      status={status(query)}
      initial={pick(
        query,
        "step",
        ["profile", "nigeria", "international", "verify", "liveness", "approved"],
        "profile",
      )}
    />
  );
}
