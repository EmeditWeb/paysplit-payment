import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadKyc, loadMember } from "@/live/account";
import { LiveKyc } from "@/live/views";

export const metadata: Metadata = {
  title: "Identity Verification",
  description: "Complete PaySplit identity verification.",
};

export default async function Page() {
  const [member, kyc] = await Promise.all([loadMember(), loadKyc()]);
  if (member.onboarding === "verified") redirect("/dashboard");
  if (member.onboarding === "setup" || kyc?.status === "approved") redirect("/setup");
  return kyc ? (
    <LiveKyc initial={kyc} />
  ) : (
    <LiveKyc initial={null} loadError="We couldn't load your verification. Refresh to try again." />
  );
}
