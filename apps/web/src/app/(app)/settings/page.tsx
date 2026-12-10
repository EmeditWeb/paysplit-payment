import { tierFor } from "@paysplit/contracts";
import type { Metadata } from "next";
import { loadKyc, loadMember, loadSplit, salaryAccountFor } from "@/live/account";
import { toWallet } from "@/live/split-data";
import { LiveSettings } from "@/live/views";
import { pick, type Query } from "@/screens/route-values";
import { ProfileSession } from "./profile-session";

export const metadata: Metadata = {
  title: "Profile and Settings",
  description: "Manage your profile, security, notifications, and salary details.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const member = await loadMember();
  const [kyc, split, query] = await Promise.all([
    loadKyc(),
    member.onboarding === "kyc" ? null : loadSplit(),
    searchParams,
  ]);
  return (
    <ProfileSession>
      <LiveSettings
        member={member}
        account={salaryAccountFor(member, kyc)}
        salarySource={split?.setup.salarySource ?? null}
        wallets={split?.wallets.map(toWallet) ?? []}
        tier={tierFor(member.onboarding)}
        initial={pick(query, "tab", ["profile", "security", "notifications", "devices", "salary"], "profile")}
      />
    </ProfileSession>
  );
}
