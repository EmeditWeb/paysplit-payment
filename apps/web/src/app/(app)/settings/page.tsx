import { tierFor } from "@paysplit/contracts";
import type { Metadata } from "next";
import { loadMember, pendingAccount } from "@/live/account";
import { LiveSettings } from "@/live/views";
import { pick, type Query } from "@/screens/route-values";
import { ProfileSession } from "./profile-session";

export const metadata: Metadata = {
  title: "Profile and Settings",
  description: "Manage your profile, security, notifications, and salary details.",
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const [member, query] = await Promise.all([loadMember(), searchParams]);
  return (
    <ProfileSession>
      <LiveSettings
        member={member}
        account={pendingAccount(member)}
        tier={tierFor(member.onboarding)}
        initial={pick(query, "tab", ["profile", "security", "notifications", "devices", "salary"], "profile")}
      />
    </ProfileSession>
  );
}
