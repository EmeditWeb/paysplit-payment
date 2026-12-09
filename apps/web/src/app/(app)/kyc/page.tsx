import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadMember } from "@/live/account";
import { LiveKyc } from "@/live/views";
import { pick, type Query } from "@/screens/route-values";

export const metadata: Metadata = {
  title: "Identity Verification",
  description: "Complete PaySplit identity verification.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const [member, query] = await Promise.all([loadMember(), searchParams]);
  if (member.onboarding === "setup") redirect("/setup");
  if (member.onboarding === "verified") redirect("/dashboard");
  return (
    <LiveKyc
      initialMethod={pick(query, "method", ["BVN", "NIN"], "BVN")}
      phoneHint={member.phoneNumber ? `••••••••${member.phoneNumber.slice(-2)}` : "your phone"}
      initial={pick(query, "step", ["profile", "nigeria", "international", "verify", "liveness"], "profile")}
    />
  );
}
