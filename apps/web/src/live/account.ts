import { auth, currentUser } from "@clerk/nextjs/server";
import {
  avatarUrlFrom,
  type BankView,
  type BeneficiaryView,
  type CardView,
  type KycState,
  type Me,
  type MoneySummary,
  type NotificationView,
  type OnboardingStage,
  onboardingFrom,
  type SetupState,
  type SplitRuleView,
  type TransactionView,
  type TwoFactorState,
  type WalletView,
} from "@paysplit/contracts";
import { greeting, type Money } from "@paysplit/ui";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Account, CashPeriod } from "@/screens/fixtures";
import type { DashboardData } from "@/screens/overview";
import { ngn, page, preview, type SplitData, toTransaction, toWallet } from "./split-data";

export type Member = {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  createdAt: string;
  onboarding: OnboardingStage;
  avatarUrl: string | null;
};

/** Whether two-factor is on, and whether this sign-in still owes a code. */
export const loadTwoFactor = cache(() => load<TwoFactorState>("/v1/two-factor"));

/**
 * The signed-in member as Clerk knows them, fetched once per request. The (app) layout guarantees a session. A sign-in
 * that still owes a two-factor code is sent to give it; the API refuses it everything else anyway.
 */
export const loadMember = cache(async (): Promise<Member> => {
  const [user, twoFactor] = await Promise.all([currentUser(), loadTwoFactor()]);
  if (!user) redirect("/sign-in");
  if (twoFactor && !twoFactor.passed) redirect("/two-factor");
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

/** Calls the API as the signed-in member. null when it refuses or can't be reached. */
async function load<T>(path: string, method: "GET" | "POST" = "GET"): Promise<T | null> {
  const token = await (await auth()).getToken();
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  }).catch(() => null);
  return res?.ok ? ((await res.json()) as T) : null;
}
const loadList = async <T>(path: string) => (await load<{ data: T[] }>(path))?.data ?? null;

/** Where the member is in KYC, fetched once per request. */
export const loadKyc = cache(() => load<KycState>("/v1/kyc"));

/** The member's account ID and username. */
export const loadMe = () => load<Me>("/v1/me");

/** Free usernames to offer a member who hasn't chosen one. */
export const loadUsernameSuggestions = () => loadList<string>("/v1/me/username-suggestions");

/** The member's card, issued on first use. Only verified members have one. */
export const loadCard = () => load<CardView>("/v1/card", "POST");

/** Setup, wallets, beneficiaries and rules. null when any of them can't be loaded, so nothing looks missing. */
export const loadSplit = cache(async (): Promise<SplitData | null> => {
  const [setup, wallets, beneficiaries, rules] = await Promise.all([
    load<SetupState>("/v1/setup"),
    loadList<WalletView>("/v1/wallets"),
    loadList<BeneficiaryView>("/v1/beneficiaries"),
    loadList<SplitRuleView>("/v1/split-rules"),
  ]);
  return setup && wallets && beneficiaries && rules ? { setup, wallets, beneficiaries, rules } : null;
});

type TransactionPage = { data: TransactionView[]; nextCursor: string | null };
export const loadTransactions = async (query = "") => {
  const found = await load<TransactionPage>(`/v1/transactions${query}`);
  return found && { data: found.data.map(toTransaction), nextCursor: found.nextCursor };
};
export const loadTransaction = async (id: string) => {
  const found = await load<TransactionView>(`/v1/transactions/${encodeURIComponent(id)}`);
  return found && toTransaction(found);
};
export const loadSummary = () => load<MoneySummary>("/v1/money/summary");

/** Everything the dashboard shows about money that has moved. null when any of it can't be loaded. */
export async function loadMoney() {
  const [summary, transactions, notifications] = await Promise.all([
    loadSummary(),
    loadTransactions(),
    loadList<NotificationView>("/v1/notifications"),
  ]);
  return summary && transactions && notifications ? { summary, transactions, notifications } : null;
}
type MoneyData = NonNullable<Awaited<ReturnType<typeof loadMoney>>>;

/** Empty when the bank directory is down: only adding a beneficiary needs it, and everything else still works. */
export const loadBanks = async () => (await loadList<BankView>("/v1/banks")) ?? [];

/** The member's salary account. None is issued until KYC passes. */
export function salaryAccountFor(member: Member, kyc: KycState | null): Account {
  const account = kyc?.salaryAccount;
  if (account)
    return {
      accountNumber: account.accountNumber,
      name: account.accountName,
      bankName: account.bankName,
      status: "active",
    };
  return {
    accountNumber: "",
    name: `${member.firstName} ${member.lastName}`.trim(),
    bankName: !kyc
      ? "Couldn't load. Refresh to try again."
      : kyc.status === "approved"
        ? "Being created"
        : "Assigned after verification",
    status: "pending",
  };
}

const zero: Money = { amountMinor: 0, currency: "NGN" };

const monthName = new Intl.DateTimeFormat("en-NG", { month: "short", timeZone: "UTC" });
/** How much more or less was split this month than last month. 0 when there was nothing last month. */
function change(periods: MoneySummary["cashFlow"]): number {
  const total = (p?: MoneySummary["cashFlow"][number]) =>
    p ? p.wallet.amountMinor + p.beneficiary.amountMinor : 0;
  const last = total(periods.at(-2));
  return last ? Math.round(((total(periods.at(-1)) - last) * 10_000) / last) : 0;
}

/**
 * The dashboard. Until a salary has been split, the partition shows what the rules plan to do, labelled as a plan.
 * `money` is null only while KYC isn't finished or on the setup page, where nothing has moved yet.
 */
export function dashboardData(
  member: Member,
  kyc: KycState | null,
  split: SplitData | null,
  money: MoneyData | null = null,
): DashboardData {
  const summary = money?.summary;
  const latest = summary?.latest;
  const plan = split ? preview(split) : null;
  const hasActiveRule = split?.rules.some((r) => r.status === "active");
  return {
    greeting: greeting(),
    name: member.firstName,
    createdAt: new Date().toISOString(),
    salaryAccount: salaryAccountFor(member, kyc),
    balance: summary?.balance ?? zero,
    allocated: latest?.allocated ?? zero,
    received: summary?.received ?? zero,
    distributed: summary?.distributed ?? zero,
    walletBalance: ngn(split?.wallets.reduce((sum, w) => sum + w.balance.amountMinor, 0) ?? 0),
    nextSplitAt: hasActiveRule ? (split?.setup.salarySource?.nextPayday ?? null) : null,
    cashFlow: (summary?.cashFlow ?? []).map(
      (p): CashPeriod => ({
        month: p.month,
        label: monthName.format(new Date(p.month)),
        wallet: p.wallet,
        beneficiary: p.beneficiary,
      }),
    ),
    parts: latest
      ? latest.parts.map((p) => ({
          label: p.name,
          money: p.money,
          basisPoints: p.basisPoints,
          tone: p.type === "wallet" ? "blue" : "green",
        }))
      : (plan?.parts ?? []),
    partsPlanned: !latest && Boolean(plan?.parts.length),
    remaining: latest?.remaining ?? (plan?.parts.length ? plan.remaining : zero),
    transactions: money?.transactions ?? page([]),
    wallets: page(split?.wallets.map(toWallet) ?? []),
    onboarding: member.onboarding,
    changeBasisPoints: change(summary?.cashFlow ?? []),
    notifications: money?.notifications ?? [],
  };
}
