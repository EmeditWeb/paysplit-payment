import type { Metadata } from "next";
import { AuthFlow } from "@/auth/auth-flow";

export const metadata: Metadata = {
  title: "Verify Email",
  description: "Verify your email address to continue setting up PaySplit.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  return <AuthFlow flow={welcome === "1" ? "welcome" : "verify-email"} />;
}
