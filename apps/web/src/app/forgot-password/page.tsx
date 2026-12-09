import type { Metadata } from "next";
import { AuthPreview } from "@/screens/auth";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Forgot Password",
  description: "Request a password reset for your PaySplit account.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <AuthPreview flow={"forgot-password"} status={status(query)} />;
}
