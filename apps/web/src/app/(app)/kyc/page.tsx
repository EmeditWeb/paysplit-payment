import { auth } from "@clerk/nextjs/server";
import type { KycState } from "@paysplit/contracts";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadMember } from "@/live/account";
import { LiveKyc } from "@/live/views";

export const metadata: Metadata = {
  title: "Identity Verification",
  description: "Complete PaySplit identity verification.",
};

/** Where the member is in KYC, from the API. null when the API can't be reached. */
async function loadKyc(): Promise<KycState | null> {
  const token = await (await auth()).getToken();
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/kyc`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  }).catch(() => null);
  return res?.ok ? ((await res.json()) as KycState) : null;
}

export default async function Page() {
  const [member, kyc] = await Promise.all([loadMember(), loadKyc()]);
  if (member.onboarding === "setup" || kyc?.status === "approved") redirect("/setup");
  if (member.onboarding === "verified") redirect("/dashboard");
  return kyc ? (
    <LiveKyc initial={kyc} />
  ) : (
    <LiveKyc initial={null} loadError="We couldn't load your verification. Refresh to try again." />
  );
}
