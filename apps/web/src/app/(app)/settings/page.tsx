import { notificationPreferencesFrom, tierFor } from "@paysplit/contracts";
import type { Metadata } from "next";
import {
  loadKyc,
  loadMe,
  loadMember,
  loadSplit,
  loadTwoFactor,
  loadUsernameSuggestions,
  salaryAccountFor,
} from "@/live/account";
import { toWallet } from "@/live/split-data";
import { LiveSettings } from "@/live/views";
import { pick, type Query } from "@/screens/route-values";
import { ProfileSession } from "./profile-session";

export const metadata: Metadata = {
  title: "Profile and Settings",
  description: "Manage your profile, security, notifications, and salary details.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const [member, kyc, me, split, twoFactor, query] = await Promise.all([
    loadMember(),
    loadKyc(),
    loadMe(),
    loadSplit(),
    loadTwoFactor(),
    searchParams,
  ]);
  const suggestions = me && !me.username ? await loadUsernameSuggestions() : null;
  return (
    <ProfileSession
      accountId={me?.accountId}
      canSetMobileNumber={member.onboarding === "kyc" && kyc?.nextStep === "profile"}
      username={me?.username ?? undefined}
      usernameChangeableAt={me?.usernameChangeableAt ?? null}
      suggestions={suggestions ?? []}
    >
      <LiveSettings
        member={{ ...member, phoneNumber: kyc?.maskedPhone ?? member.phoneNumber }}
        username={me?.username ?? ""}
        notifications={notificationPreferencesFrom(me?.notifications)}
        account={salaryAccountFor(member, kyc)}
        salarySource={split?.setup.salarySource ?? null}
        wallets={split?.wallets.map(toWallet) ?? []}
        tier={tierFor(member.onboarding)}
        twoFactorOn={twoFactor?.enabled ?? false}
        initial={pick(query, "tab", ["profile", "security", "notifications", "devices", "salary"], "profile")}
        section={pick(query, "section", ["photo", "username", ""], "") || undefined}
      />
    </ProfileSession>
  );
}
