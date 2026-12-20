import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSignIn } from "@/auth/admin-sign-in";
import type { Query } from "@/screens/route-values";

export const metadata: Metadata = { title: "Sign In", description: "Sign in to PaySplit Admin." };

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const { denied, step } = await searchParams;
  if (!denied && !step && (await auth()).userId) redirect("/");
  return <AdminSignIn denied={denied === "1"} twoFactor={step === "two-factor"} />;
}
