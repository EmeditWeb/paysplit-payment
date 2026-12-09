import { currentUser } from "@clerk/nextjs/server";
import { avatarUrlFrom, type OnboardingStage, onboardingFrom } from "@paysplit/contracts";
import { greeting, type Money } from "@paysplit/ui";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Account } from "@/screens/fixtures";
import type { DashboardData } from "@/screens/overview";

export type Member = {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  createdAt: string;
  onboarding: OnboardingStage;
  avatarUrl: string | null;
};

/** The signed-in member as Clerk knows them, fetched once per request. The (app) layout guarantees a session. */
export const loadMember = cache(async (): Promise<Member> => {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  return {
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    email: user.primaryEmailAddress?.emailAddress ?? "",
    phoneNumber: user.primaryPhoneNumber?.phoneNumber ?? "",
    createdAt: new Date(user.createdAt).toISOString(),
    onboarding: onboardingFrom(user.publicMetadata),
    avatarUrl: avatarUrlFrom(user.publicMetadata),
  };
});

/** No salary account is issued until KYC passes. */
export function pendingAccount(member: Member): Account {
  return {
    accountNumber: "",
    name: `${member.firstName} ${member.lastName}`.trim(),
    bankName: "Assigned after verification",
    status: "pending",
  };
}

const zero: Money = { amountMinor: 0, currency: "NGN" };

/** A member's dashboard before any salary has landed: real name and date, nothing invented. */
export function newMemberDashboard(member: Member): DashboardData {
  return {
    greeting: greeting(),
    name: member.firstName,
    createdAt: new Date().toISOString(),
    salaryAccount: pendingAccount(member),
    balance: zero,
    allocated: zero,
    walletBalance: zero,
    nextSplitAt: null,
    cashFlow: [],
    parts: [],
    remaining: zero,
    transactions: { data: [], nextCursor: null },
    wallets: { data: [], nextCursor: null },
    onboarding: member.onboarding,
    changeBasisPoints: 0,
  };
}
