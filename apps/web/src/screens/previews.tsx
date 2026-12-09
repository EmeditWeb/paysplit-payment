"use client";

import { Toast } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  DestinationDetail,
  type DestinationDialog,
  DestinationsScreen,
  type DestinationTab,
} from "./destinations";
import {
  asMoney,
  beneficiaries,
  cashFlow,
  date,
  page,
  profile,
  salaryAccount,
  splitRules,
  type Transaction,
  transactions,
  wallets,
} from "./fixtures";
import { type LedgerFilter, ReceiptScreen, TransactionsScreen } from "./ledger";
import { KycScreen, type KycStage, SetupScreen, type SetupStage } from "./onboarding";
import { AnalyticsScreen, type DashboardData, DashboardScreen } from "./overview";
import { type RuleFilter, RulesScreen } from "./rules";
import { SettingsScreen, type SettingsTab } from "./settings";
import type { FormValues, ScreenStatus } from "./shared";

export const dashboardData: DashboardData = {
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
  transactions: page(transactions.slice(0, 2)),
  wallets: page(wallets),
  onboarding: "verified",
  changeBasisPoints: 1800,
};
function exportCsv(rows: readonly Transaction[]) {
  const cells = [
    ["Reference", "Destination", "Category", "Date", "Status", "Amount minor", "Currency"],
    ...rows.map((row) => [
      row.reference,
      row.destination,
      row.category,
      row.createdAt,
      row.status,
      String(row.money.amountMinor),
      row.money.currency,
    ]),
  ];
  const csv = cells
    .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "paysplit-transactions.csv";
  link.click();
  URL.revokeObjectURL(url);
}
function usePreview(initial: ScreenStatus) {
  const [status, setStatus] = useState(initial);
  return { status, onRetry: () => setStatus("default"), success: () => setStatus("success") };
}
const noSubmit = false;

export function DashboardPreview({ status, variant }: { status: ScreenStatus; variant?: string }) {
  const router = useRouter();
  const state = usePreview(status);
  const onboarding = variant === "kyc" ? "kyc" : variant === "setup" ? "setup" : "verified";
  const data: DashboardData =
    onboarding === "verified"
      ? dashboardData
      : {
          ...dashboardData,
          onboarding,
          balance: asMoney(0),
          allocated: asMoney(0),
          walletBalance: asMoney(0),
          wallets: page([]),
          transactions: page([]),
          cashFlow: [],
          parts: [],
          remaining: asMoney(0),
          nextSplitAt: null,
          salaryAccount: { ...salaryAccount, status: "pending" },
        };
  return (
    <DashboardScreen
      data={data}
      onExport={() => exportCsv(data.transactions.data)}
      onSignOut={() => router.push("/sign-in")}
      status={state.status}
      onRetry={state.onRetry}
      openModal={
        variant === "profile" ||
        variant === "notifications" ||
        variant === "signOut" ||
        variant === "onboarding"
          ? variant
          : null
      }
    />
  );
}

export function AnalyticsPreview({ status }: { status: ScreenStatus }) {
  const state = usePreview(status);
  return (
    <AnalyticsScreen
      data={dashboardData}
      status={state.status}
      onRetry={state.onRetry}
      onExport={() => exportCsv(transactions)}
    />
  );
}

export function LedgerPreview({ status, id }: { status: ScreenStatus; id?: string }) {
  const router = useRouter();
  const state = usePreview(status);
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [search, setSearch] = useState("");
  const [size, setSize] = useState(3);
  const filtered = transactions.filter(
    (row) =>
      (filter === "all" || row.destinationType === filter) &&
      [row.reference, row.destination, row.category].some((value) =>
        value.toLowerCase().includes(search.toLowerCase()),
      ),
  );
  const transaction = transactions.find((item) => item.id === id);
  if (transaction)
    return (
      <ReceiptScreen
        transactions={page(transactions)}
        transaction={transaction}
        open
        onClose={() => router.push("/transactions")}
        onExport={() => exportCsv([transaction])}
        status={state.status}
        onRetry={state.onRetry}
      />
    );
  return (
    <TransactionsScreen
      transactions={page(
        filtered.slice(0, size),
        filtered.length > size ? (filtered[size - 1]?.id ?? null) : null,
      )}
      status={state.status}
      onRetry={state.onRetry}
      onExport={() => exportCsv(filtered)}
      filter={filter}
      search={search}
      onFilterChange={setFilter}
      onSearchChange={setSearch}
      onLoadMore={() => setSize(size + 3)}
    />
  );
}

const kycProgress: Record<KycStage, KycStage> = {
  profile: "nigeria",
  nigeria: "verify",
  international: "liveness",
  verify: "liveness",
  liveness: "approved",
  approved: "approved",
};
const kycBack: Record<KycStage, KycStage> = {
  profile: "profile",
  nigeria: "profile",
  international: "profile",
  verify: "nigeria",
  liveness: "verify",
  approved: "liveness",
};
export function KycPreview({ status, initial }: { status: ScreenStatus; initial: KycStage }) {
  const router = useRouter();
  const state = usePreview(status);
  const [stage, setStage] = useState(initial);
  return (
    <KycScreen
      stage={stage}
      phoneHint="••••••••78"
      status={state.status}
      onRetry={state.onRetry}
      onStageChange={setStage}
      onPrevious={() => setStage(kycBack[stage])}
      onSkip={() => router.push("/dashboard?variant=kyc")}
      onResend={state.success}
      onSubmit={() => setStage(kycProgress[stage])}
      onCapture={() => setStage("approved")}
      onClose={() => setStage("liveness")}
      submitting={noSubmit}
    />
  );
}

const setupProgress: Record<SetupStage, SetupStage> = {
  income: "bank",
  bank: "wallet",
  card: "wallet",
  wallet: "recipient",
  recipient: "rule",
  rule: "complete",
  complete: "complete",
};
const setupBack: Record<SetupStage, SetupStage> = {
  income: "income",
  bank: "income",
  card: "income",
  wallet: "bank",
  recipient: "wallet",
  rule: "recipient",
  complete: "rule",
};
export function SetupPreview({ status, initial }: { status: ScreenStatus; initial: SetupStage }) {
  const router = useRouter();
  const state = usePreview(status);
  const [stage, setStage] = useState(initial);
  return (
    <SetupScreen
      stage={stage}
      background={<DashboardPreview status="default" />}
      wallets={wallets}
      beneficiaries={beneficiaries}
      status={state.status}
      onRetry={state.onRetry}
      onClose={() => router.push("/dashboard")}
      onStageChange={setStage}
      onPrevious={() => setStage(setupBack[stage])}
      onSkip={() => setStage("wallet")}
      onSubmit={() => setStage(setupProgress[stage])}
      submitting={noSubmit}
    />
  );
}

export function DestinationsPreview({
  status,
  initialTab,
  initialDialog,
  id,
}: {
  status: ScreenStatus;
  initialTab: DestinationTab;
  initialDialog: DestinationDialog;
  id?: string;
}) {
  const router = useRouter();
  const state = usePreview(status);
  const [tab, setTab] = useState(initialTab);
  const [dialog, setDialog] = useState(initialDialog);
  const [walletList, setWallets] = useState(wallets);
  const [beneficiaryList, setBeneficiaries] = useState(beneficiaries);
  const wallet = walletList.find((item) => item.id === id);
  const beneficiary = beneficiaryList.find((item) => item.id === id);
  const save = (values: FormValues) => {
    if (dialog === "wallet" && typeof values.name === "string")
      setWallets([
        ...walletList,
        {
          id: crypto.randomUUID(),
          name: values.name,
          category: String(values.category),
          balance: asMoney(0),
          target:
            typeof values.target === "object" && "amountMinor" in values.target ? values.target : asMoney(0),
          basisPoints: 0,
          createdAt: date,
          tone: "blue",
        },
      ]);
    if (dialog === "beneficiary" && typeof values.accountNumber === "string")
      setBeneficiaries([
        ...beneficiaryList,
        {
          id: crypto.randomUUID(),
          name: "New beneficiary",
          bankName: String(values.bankName),
          accountNumber: values.accountNumber,
          category: String(values.category),
          createdAt: date,
          nextSplitAt: date,
          active: true,
          narrative: String(values.narrative ?? ""),
        },
      ]);
    setDialog(null);
    state.success();
  };
  if (wallet || beneficiary)
    return (
      <DestinationDetail
        {...(wallet ? { wallet } : {})}
        {...(beneficiary ? { beneficiary } : {})}
        status={state.status}
        onRetry={state.onRetry}
        dialog={dialog}
        onOpen={setDialog}
        transactions={page(
          transactions.filter((item) => item.destinationType === (wallet ? "wallet" : "beneficiary")),
        )}
        {...(splitRules[0] ? { linkedRule: splitRules[0] } : {})}
        onSubmit={save}
        submitting={noSubmit}
      />
    );
  return (
    <DestinationsScreen
      status={state.status}
      onRetry={state.onRetry}
      dialog={dialog}
      onOpen={setDialog}
      tab={tab}
      onTabChange={setTab}
      wallets={page(walletList)}
      beneficiaries={page(beneficiaryList)}
      transactions={page(transactions.filter((item) => item.destinationType === "wallet"))}
      onCreateRule={() => router.push("/split-rules?action=create")}
      onSubmit={save}
      submitting={noSubmit}
    />
  );
}

export function RulesPreview({ status, create }: { status: ScreenStatus; create: boolean }) {
  const state = usePreview(status);
  const [rules, setRules] = useState(splitRules);
  const [filter, setFilter] = useState<RuleFilter>("all");
  const [dialog, setDialog] = useState<"create" | "detail" | null>(create ? "create" : null);
  const [selected, setSelected] = useState<string | null>(null);
  const row = rules.find((rule) => rule.id === selected) ?? null;
  return (
    <RulesScreen
      status={state.status}
      onRetry={state.onRetry}
      splitRules={page(rules.filter((rule) => filter === "all" || rule.status === filter))}
      salary={dashboardData.balance}
      allocated={dashboardData.allocated}
      remaining={dashboardData.remaining}
      basisPoints={7206}
      wallets={wallets}
      beneficiaries={beneficiaries}
      filter={filter}
      onFilterChange={setFilter}
      dialog={dialog}
      selected={row}
      onOpen={(open, rule) => {
        setDialog(open);
        setSelected(rule?.id ?? null);
      }}
      onToggle={(id, active) => {
        setRules(
          rules.map((item) => (item.id === id ? { ...item, status: active ? "active" : "paused" } : item)),
        );
        setDialog(null);
        state.success();
      }}
      onSubmit={(values) => {
        if (typeof values.name === "string") {
          const money =
            typeof values.money === "object" && "amountMinor" in values.money ? values.money : asMoney(0);
          const destination =
            [...wallets, ...beneficiaries].find((item) => item.id === values.destinationId)?.name ??
            "Destination";
          setRules([
            ...rules,
            {
              id: crypto.randomUUID(),
              name: values.name,
              destination,
              allocation:
                typeof values.basisPoints === "number" ? { basisPoints: values.basisPoints } : { money },
              status: "active",
              createdAt: date,
              priority: Number(values.priority ?? 10),
              allocated: asMoney(0),
              condition: String(values.condition),
              mode: String(values.mode),
            },
          ]);
        }
        setDialog(null);
        state.success();
      }}
      submitting={noSubmit}
    />
  );
}

export function SettingsPreview({ status, initial }: { status: ScreenStatus; initial: SettingsTab }) {
  const [tab, setTab] = useState(initial);
  const [openAccount, setOpenAccount] = useState(false);
  const state = usePreview(status);
  const [preferences, setPreferences] = useState<Record<string, boolean>>({
    salary: true,
    security: true,
    email: false,
  });
  const [devices, setDevices] = useState([
    {
      id: "bb311fff-38ee-43ed-9de9-df281d713e51",
      name: "Chrome on Windows",
      location: "Lagos, Nigeria",
      createdAt: date,
      current: true,
    },
    {
      id: "cc76bb91-fd78-4f66-9bdd-8db660291c9a",
      name: "Safari on iPhone",
      location: "Lagos, Nigeria",
      createdAt: date,
      current: false,
    },
  ]);
  const [message, setMessage] = useState("");
  return (
    <>
      <SettingsScreen
        status={state.status}
        onRetry={state.onRetry}
        profile={profile}
        salaryAccount={salaryAccount}
        wallets={page(wallets)}
        devices={page(devices)}
        tab={tab}
        onTabChange={setTab}
        onRevoke={(id) => {
          setDevices(devices.filter((item) => item.id !== id));
          setMessage("Device access revoked for this preview.");
        }}
        preferences={preferences}
        onPreferenceChange={(key, checked) => setPreferences({ ...preferences, [key]: checked })}
        openAccount={openAccount}
        onAccountChange={setOpenAccount}
        onSubmit={state.success}
        submitting={noSubmit}
      />
      {message ? (
        <div className="fixed right-4 bottom-4 z-40">
          <Toast tone="success" title={message} onDismiss={() => setMessage("")} />
        </div>
      ) : null}
    </>
  );
}
