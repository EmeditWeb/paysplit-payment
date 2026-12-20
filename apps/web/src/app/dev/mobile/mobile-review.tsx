"use client";

import { type CursorPage, Toast } from "@paysplit/ui";
import { useState } from "react";
import { type AuthFlow, AuthScreen } from "@/screens/auth";
import {
  DestinationDetail,
  type DestinationDialog,
  DestinationsScreen,
  type DestinationTab,
} from "@/screens/destinations";
import {
  asMoney,
  beneficiaries,
  cashFlow,
  date,
  page,
  profile,
  type SplitRule,
  salaryAccount,
  splitRules,
  transactions,
  wallets,
} from "@/screens/fixtures";
import { type LedgerFilter, ReceiptScreen, TransactionsScreen } from "@/screens/ledger";
import { KycScreen, type KycStage, SetupScreen, type SetupStage } from "@/screens/onboarding";
import { AnalyticsScreen, type DashboardData, DashboardScreen } from "@/screens/overview";
import { GuideProvider, type GuideStore } from "@/screens/product-guide";
import { ProfileIdentityProvider } from "@/screens/profile-identity";
import { type RuleDialog, type RuleFilter, RulesScreen } from "@/screens/rules";
import { SettingsScreen, type SettingsTab } from "@/screens/settings";
import { type FormValues, MemberProvider, type ScreenStatus } from "@/screens/shared";

const fixture: DashboardData = {
  greeting: "Good Afternoon",
  name: profile.firstName,
  createdAt: date,
  salaryAccount,
  balance: asMoney(85000000),
  allocated: asMoney(61250000),
  walletBalance: asMoney(47750000),
  nextSplitAt: "2025-12-28T10:00:00Z",
  cashFlow,
  parts: [
    { label: "Wallets", money: asMoney(47750000), basisPoints: 5618, tone: "blue" },
    { label: "Beneficiaries", money: asMoney(13500000), basisPoints: 1588, tone: "green" },
    { label: "Remaining", money: asMoney(23750000), basisPoints: 2794, tone: "gray" },
  ],
  remaining: asMoney(23750000),
  transactions: page(transactions),
  wallets: page(wallets),
  onboarding: "verified",
  changeBasisPoints: 1800,
  received: asMoney(85000000),
  distributed: asMoney(61250000),
  notifications: transactions.map((t) => ({
    id: t.id,
    kind: t.status === "failed" ? "failed" : t.destinationType === "salary" ? "salary" : "transfer",
    title: t.destinationType === "salary" ? "Salary received" : `Transfer ${t.status}`,
    body: t.destination,
    link: `/transactions/${t.id}`,
    read: false,
    createdAt: t.createdAt,
  })),
};

const authFlows = [
  "sign-in",
  "sign-up",
  "verify-email",
  "forgot-password",
  "reset-password",
  "welcome",
] as const;
const kycStages = ["profile", "nigeria", "international", "verify", "liveness", "approved"] as const;
const setupStages = ["income", "bank", "card", "wallet", "recipient", "rule", "complete"] as const;
const settings = ["profile", "security", "notifications", "devices", "salary"] as const;
const states = ["default", "loading", "empty", "error", "success"] as const;
const noAction = () => undefined;
const demoDevices = [
  { id: "1", name: "iPhone XR", location: "Lagos, Nigeria", createdAt: date, current: true },
  { id: "2", name: "Samsung S22 Ultra", location: "Ogun, Nigeria", createdAt: date, current: false },
];

function option<T extends string>(value: string, values: readonly T[], fallback: T): T {
  return values.find((item) => item === value) ?? fallback;
}

function fixtureList<T>(items: T[], empty: boolean): CursorPage<T> {
  return page(empty ? [] : items);
}

export function MobileReview({
  showGuide,
  ...props
}: {
  screen: string;
  variant: string;
  initialState: string;
  showGuide: boolean;
}) {
  const [store] = useState<GuideStore>(() => {
    const seen = new Set<string>();
    return {
      read: async () => [...seen],
      mark: async (name) => {
        seen.add(name);
      },
      clear: async () => {
        seen.clear();
      },
    };
  });
  return (
    <MemberProvider
      value={{ name: "Paul Clarke", avatarUrl: "/foundations/mobile-avatar.png", locked: false }}
    >
      {showGuide ? (
        <GuideProvider store={store}>
          <ProfileIdentityProvider
            value={{ username: "paulclarke", accountId: "100234567", onSignOut: noAction }}
          >
            <ReviewScreen {...props} />
          </ProfileIdentityProvider>
        </GuideProvider>
      ) : (
        <ReviewScreen {...props} />
      )}
    </MemberProvider>
  );
}

function ReviewScreen({
  screen,
  variant,
  initialState,
}: {
  screen: string;
  variant: string;
  initialState: string;
}) {
  const [status, setStatus] = useState<ScreenStatus>(option(initialState, states, "default"));
  const [auth, setAuth] = useState<AuthFlow>(option(variant, authFlows, "sign-in"));
  const [kyc, setKyc] = useState<KycStage>(
    variant === "verify-nin" ? "verify" : option(variant, kycStages, "profile"),
  );
  const [setup, setSetup] = useState<SetupStage>(option(variant, setupStages, "income"));
  const [method, setMethod] = useState<"BVN" | "NIN">(variant === "verify-nin" ? "NIN" : "BVN");
  const [tab, setTab] = useState<SettingsTab>(option(variant, settings, "profile"));
  const [destinationTab, setDestinationTab] = useState<DestinationTab>(
    variant === "beneficiaries" || variant === "add-beneficiary" ? "beneficiaries" : "wallets",
  );
  const [destinationDialog, setDestinationDialog] = useState<DestinationDialog>(
    variant === "create-wallet"
      ? "wallet"
      : variant === "add-beneficiary"
        ? "beneficiary"
        : variant === "move"
          ? "move"
          : variant === "edit"
            ? "edit"
            : null,
  );
  const [rulesDialog, setRulesDialog] = useState<RuleDialog | null>(
    variant === "create" ? "create" : variant === "detail" ? "detail" : null,
  );
  const [selected, setSelected] = useState<SplitRule | null>(
    variant === "detail" ? (splitRules[0] ?? null) : null,
  );
  const [ruleFilter, setRuleFilter] = useState<RuleFilter>("all");
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(true);
  const [accountOpen, setAccountOpen] = useState(variant === "account");
  const [preferences, setPreferences] = useState<Record<string, boolean>>({ email: true, salary: true });
  const [devices, setDevices] = useState(demoDevices);
  const succeeded = () => setStatus("success");
  const state = { status, onRetry: () => setStatus("default") };
  const form = { submitting: false, onSubmit: succeeded };
  const empty = status === "empty";
  const visibleTransactions = fixtureList(
    transactions.filter(
      (item) =>
        (ledgerFilter === "all" || item.destinationType === ledgerFilter) &&
        `${item.destination} ${item.reference}`.toLowerCase().includes(search.trim().toLowerCase()),
    ),
    empty,
  );
  const dashboard: DashboardData =
    variant === "onboarding"
      ? { ...fixture, onboarding: "kyc" as const }
      : variant === "onboarding-setup"
        ? { ...fixture, onboarding: "setup" as const }
        : variant === "before-deposit" || variant === "before-verification"
          ? {
              ...fixture,
              balance: asMoney(0),
              allocated: asMoney(0),
              walletBalance: asMoney(0),
              remaining: asMoney(0),
              nextSplitAt: null,
              cashFlow: [],
              parts: [],
              onboarding: variant === "before-verification" ? "kyc" : "verified",
              transactions: page([]),
              wallets: page([]),
              changeBasisPoints: 0,
              received: asMoney(0),
              distributed: asMoney(0),
              notifications: [],
            }
          : fixture;

  if (screen === "auth") {
    return (
      <AuthScreen
        {...state}
        {...form}
        flow={auth}
        email={profile.email}
        name={profile.firstName}
        onClose={() => setAuth("sign-in")}
        onResend={succeeded}
        onSubmit={() =>
          auth === "sign-up"
            ? setAuth("verify-email")
            : auth === "verify-email"
              ? setAuth("welcome")
              : succeeded()
        }
      />
    );
  }
  if (screen === "kyc") {
    const current = kyc;
    return (
      <KycScreen
        {...state}
        {...form}
        stage={current}
        identityMethod={method}
        phoneHint="••••••••78"
        onStageChange={setKyc}
        onPrevious={() => setKyc(current === "verify" ? "nigeria" : "profile")}
        onSkip={() => setKyc("profile")}
        onResend={succeeded}
        onCapture={() => setKyc("approved")}
        onClose={() => setKyc("liveness")}
        onSubmit={(values: FormValues) => {
          if (values.identityMethod === "BVN" || values.identityMethod === "NIN")
            setMethod(values.identityMethod);
          if (current === "profile") setKyc(values.country === "Nigeria" ? "nigeria" : "international");
          if (current === "nigeria") setKyc("verify");
          if (current === "verify" || current === "international") setKyc("liveness");
        }}
      />
    );
  }
  if (screen === "setup" && open) {
    return (
      <SetupScreen
        {...state}
        {...form}
        stage={setup}
        wallets={wallets}
        beneficiaries={beneficiaries}
        background={<DashboardScreen data={fixture} onExport={noAction} onSignOut={noAction} />}
        onStageChange={setSetup}
        onPrevious={() => setSetup(setupStages[Math.max(0, setupStages.indexOf(setup) - 1)] ?? "income")}
        onSkip={() => setSetup("wallet")}
        onClose={() => setOpen(false)}
        onSubmit={() =>
          setSetup(
            setupStages[Math.min(setupStages.length - 1, setupStages.indexOf(setup) + 1)] ?? "complete",
          )
        }
      />
    );
  }
  if (screen === "history")
    return (
      <TransactionsScreen
        {...state}
        transactions={visibleTransactions}
        onExport={succeeded}
        filter={ledgerFilter}
        search={search}
        onSearchChange={setSearch}
        onFilterChange={setLedgerFilter}
      />
    );
  if (screen === "receipt" && transactions[0])
    return (
      <ReceiptScreen
        {...state}
        transactions={page(transactions)}
        transaction={transactions[0]}
        open={open}
        onClose={() => setOpen(false)}
        onExport={succeeded}
      />
    );
  if (screen === "destinations")
    return (
      <DestinationsScreen
        {...state}
        {...form}
        tab={destinationTab}
        wallets={fixtureList(wallets, empty)}
        beneficiaries={fixtureList(beneficiaries, empty)}
        transactions={visibleTransactions}
        dialog={destinationDialog}
        onTabChange={setDestinationTab}
        onOpen={setDestinationDialog}
        onCreateRule={succeeded}
        onSubmit={() => {
          setDestinationDialog(null);
          succeeded();
        }}
      />
    );
  if (screen === "detail") {
    const destination =
      variant === "beneficiary" && beneficiaries[0]
        ? { beneficiary: beneficiaries[0] }
        : wallets[0]
          ? { wallet: wallets[0] }
          : null;
    if (destination)
      return (
        <DestinationDetail
          {...state}
          {...form}
          {...destination}
          transactions={visibleTransactions}
          dialog={destinationDialog}
          onOpen={setDestinationDialog}
          onSubmit={() => {
            setDestinationDialog(null);
            succeeded();
          }}
        />
      );
  }
  if (screen === "rules")
    return (
      <RulesScreen
        {...state}
        {...form}
        splitRules={fixtureList(
          splitRules.filter((rule) => ruleFilter === "all" || rule.status === ruleFilter),
          empty,
        )}
        salary={fixture.balance}
        allocated={fixture.allocated}
        remaining={fixture.remaining}
        basisPoints={7206}
        wallets={wallets}
        beneficiaries={beneficiaries}
        filter={ruleFilter}
        onFilterChange={setRuleFilter}
        dialog={rulesDialog}
        selected={selected}
        onOpen={(next, rule) => {
          setRulesDialog(next);
          setSelected(rule ?? null);
        }}
        onToggle={succeeded}
        onEdit={() => {
          setRulesDialog(null);
          succeeded();
        }}
        onDelete={() => {
          setRulesDialog(null);
          succeeded();
        }}
        onSubmit={() => {
          setRulesDialog(null);
          succeeded();
        }}
      />
    );
  if (screen === "settings")
    return (
      <>
        <SettingsScreen
          {...state}
          {...form}
          status={status === "success" ? "default" : status}
          profile={profile}
          salaryAccount={salaryAccount}
          wallets={page(wallets)}
          devices={page(devices)}
          tab={tab}
          onTabChange={setTab}
          onRevoke={(id) => setDevices((previous) => previous.filter((device) => device.id !== id))}
          preferences={preferences}
          onPreferenceChange={(key, checked) =>
            setPreferences((previous) => ({ ...previous, [key]: checked }))
          }
          openAccount={accountOpen}
          onAccountChange={setAccountOpen}
          tier="Tier 2"
          onPhotoChange={noAction}
          photoUploading={false}
          onPaymentPin={succeeded}
        />
        {status === "success" ? (
          <Toast tone="success" title="Changes saved" onDismiss={() => setStatus("default")} />
        ) : null}
      </>
    );
  if (screen === "analytics") return <AnalyticsScreen {...state} data={fixture} onExport={succeeded} />;
  return (
    <DashboardScreen
      {...state}
      data={dashboard}
      onExport={succeeded}
      onSignOut={succeeded}
      openModal={
        variant.startsWith("onboarding")
          ? "onboarding"
          : variant === "profile" || variant === "notifications" || variant === "signOut"
            ? variant
            : null
      }
    />
  );
}
