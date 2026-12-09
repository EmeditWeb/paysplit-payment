import type { Metadata } from "next";
import { AuthPreview } from "@/screens/auth";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Create an Account",
  description: "Create your PaySplit account to set up automatic salary splits.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <AuthPreview flow={"sign-up"} status={status(query)} />;
}
