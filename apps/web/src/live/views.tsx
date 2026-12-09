"use client";

import { useAuth, useClerk, useSession, useUser } from "@clerk/nextjs";
import type { SessionWithActivitiesResource } from "@clerk/nextjs/types";
import { Toast } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { describe } from "@/auth/auth-flow";
import { type DestinationDialog, DestinationsScreen, type DestinationTab } from "@/screens/destinations";
import type { Account, Transaction } from "@/screens/fixtures";
import type { KycIdentityMethod } from "@/screens/kyc-nigeria-form";
import { type LedgerFilter, TransactionsScreen } from "@/screens/ledger";
import { KycScreen, type KycStage, SetupScreen, type SetupStage } from "@/screens/onboarding";
import { AnalyticsScreen, type DashboardData, DashboardScreen } from "@/screens/overview";
import { type RuleFilter, RulesScreen } from "@/screens/rules";
import { type Device, type Profile, SettingsScreen, type SettingsTab } from "@/screens/settings";
import type { FormValues } from "@/screens/shared";
import type { Member } from "./account";
import { uploadPhoto } from "./photo";

const empty = { data: [], nextCursor: null };
const zero = { amountMinor: 0, currency: "NGN" } as const;
// Said wherever a form has nowhere to save yet, instead of pretending it worked.
const notLive =
  "This isn't saved yet. Wallets, beneficiaries, split rules and KYC go live with the PaySplit API.";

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

type Notice = { tone: "success" | "info" | "danger"; title: string } | null;
function useNotice(): [ReactNode, (notice: Notice) => void] {
  const [notice, setNotice] = useState<Notice>(null);
  const node = notice ? (
    <div className="fixed right-4 bottom-4 z-40">
      <Toast tone={notice.tone} title={notice.title} onDismiss={() => setNotice(null)} />
    </div>
  ) : null;
  return [node, setNotice];
}

export function LiveDashboard({ data }: { data: DashboardData }) {
  const { signOut } = useClerk();
  return (
    <DashboardScreen
      data={data}
      onExport={() => exportCsv(data.transactions.data)}
      onSignOut={() => signOut({ redirectUrl: "/sign-in" })}
    />
  );
}

export function LiveAnalytics({ data }: { data: DashboardData }) {
  return <AnalyticsScreen data={data} onExport={() => exportCsv(data.transactions.data)} />;
}

export function LiveTransactions() {
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [search, setSearch] = useState("");
  return (
    <TransactionsScreen
      transactions={empty}
      onExport={() => exportCsv([])}
      filter={filter}
      search={search}
      onFilterChange={setFilter}
      onSearchChange={setSearch}
      onLoadMore={() => undefined}
    />
  );
}

const kycNext: Record<KycStage, KycStage> = {
  profile: "nigeria",
  nigeria: "verify",
  international: "liveness",
  verify: "verify",
  liveness: "liveness",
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
export function LiveKyc({
  initial,
  initialMethod,
  phoneHint,
}: {
  initial: KycStage;
  initialMethod: KycIdentityMethod;
  phoneHint: string;
}) {
  const router = useRouter();
  const [stage, setStage] = useState(initial);
  const [region, setRegion] = useState(initial === "international" ? "international" : "nigeria");
  const [identityMethod, setIdentityMethod] = useState(initialMethod);
  const [maskedNumber, setMaskedNumber] = useState(phoneHint);
  const [notice, show] = useNotice();
  return (
    <>
      <KycScreen
        stage={stage}
        phoneHint={maskedNumber}
        identityMethod={identityMethod}
        codeSent={false}
        onStageChange={(next) => {
          if (next === "nigeria" || next === "international") setRegion(next);
          setStage(next);
        }}
        onPrevious={() =>
          setStage(stage === "liveness" && region === "international" ? region : kycBack[stage])
        }
        onSkip={() => router.push("/dashboard")}
        onResend={() => show({ tone: "info", title: notLive })}
        onSubmit={({ country, phoneNumber, identityMethod: method }) => {
          if (stage === "verify") {
            show({ tone: "info", title: notLive });
            return;
          }
          if (stage === "profile" && typeof phoneNumber === "string") {
            const selectedRegion = country === "Nigeria" ? "nigeria" : "international";
            setRegion(selectedRegion);
            setMaskedNumber(`••••••••${phoneNumber.slice(-2)}`);
            setStage(selectedRegion);
            return;
          }
          if (stage === "nigeria" && (method === "BVN" || method === "NIN")) setIdentityMethod(method);
          setStage(kycNext[stage]);
        }}
        // Approval comes from Dojah once KYC is wired; until then nobody is marked verified.
        onCapture={() => show({ tone: "info", title: notLive })}
        onClose={() => setStage("liveness")}
        submitting={false}
      />
      {notice}
    </>
  );
}

const setupNext: Record<SetupStage, SetupStage> = {
  income: "bank",
  bank: "wallet",
  card: "wallet",
  wallet: "recipient",
  recipient: "rule",
  rule: "rule",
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
export function LiveSetup({ initial, dashboard }: { initial: SetupStage; dashboard: DashboardData }) {
  const router = useRouter();
  const [stage, setStage] = useState(initial);
  const [notice, show] = useNotice();
  return (
    <>
      <SetupScreen
        stage={stage}
        background={<LiveDashboard data={dashboard} />}
        wallets={[]}
        beneficiaries={[]}
        onClose={() => router.push("/dashboard")}
        onStageChange={setStage}
        onPrevious={() => setStage(setupBack[stage])}
        onSkip={() => setStage("wallet")}
        onSubmit={() =>
          stage === "rule" ? show({ tone: "info", title: notLive }) : setStage(setupNext[stage])
        }
        submitting={false}
      />
      {notice}
    </>
  );
}

export function LiveDestinations({
  initialTab,
  initialDialog,
}: {
  initialTab: DestinationTab;
  initialDialog: DestinationDialog;
}) {
  const router = useRouter();
  const [tab, setTab] = useState(initialTab);
  const [dialog, setDialog] = useState(initialDialog);
  const [notice, show] = useNotice();
  return (
    <>
      <DestinationsScreen
        dialog={dialog}
        onOpen={setDialog}
        tab={tab}
        onTabChange={setTab}
        wallets={empty}
        beneficiaries={empty}
        transactions={empty}
        onCreateRule={() => router.push("/split-rules?action=create")}
        onSubmit={() => {
          setDialog(null);
          show({ tone: "info", title: notLive });
        }}
        submitting={false}
      />
      {notice}
    </>
  );
}

export function LiveRules({ create }: { create: boolean }) {
  const [filter, setFilter] = useState<RuleFilter>("all");
  const [dialog, setDialog] = useState<"create" | "detail" | null>(create ? "create" : null);
  const [notice, show] = useNotice();
  return (
    <>
      <RulesScreen
        splitRules={empty}
        salary={zero}
        allocated={zero}
        remaining={zero}
        basisPoints={0}
        wallets={[]}
        beneficiaries={[]}
        filter={filter}
        onFilterChange={setFilter}
        dialog={dialog}
        selected={null}
        onOpen={(open) => setDialog(open)}
        onToggle={() => setDialog(null)}
        onSubmit={() => {
          setDialog(null);
          show({ tone: "info", title: notLive });
        }}
        submitting={false}
      />
      {notice}
    </>
  );
}

const text = (values: FormValues, name: string) => String(values[name] ?? "").trim();

function toDevice(session: SessionWithActivitiesResource, currentId: string | undefined): Device {
  const { browserName, deviceType, city, country } = session.latestActivity;
  return {
    id: session.id,
    name: [browserName, deviceType].filter(Boolean).join(" on ") || "Unknown device",
    location: [city, country].filter(Boolean).join(", ") || "Unknown location",
    createdAt: session.lastActiveAt.toISOString(),
    current: session.id === currentId,
  };
}

export function LiveSettings({
  member,
  account,
  initial,
  tier,
}: {
  member: Member;
  account: Account;
  initial: SettingsTab;
  tier: string;
}) {
  const router = useRouter();
  const { user } = useUser();
  const { getToken } = useAuth();
  const [photoUploading, setPhotoUploading] = useState(false);
  const { session } = useSession();
  const [tab, setTab] = useState(initial);
  const [openAccount, setOpenAccount] = useState(false);
  const [preferences, setPreferences] = useState<Record<string, boolean>>({
    salary: true,
    security: true,
    email: false,
  });
  const [sessions, setSessions] = useState<SessionWithActivitiesResource[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>();
  const [submitting, setSubmitting] = useState(false);
  const [notice, show] = useNotice();

  const loadSessions = useCallback(async () => {
    if (user) setSessions(await user.getSessions());
  }, [user]);
  useEffect(() => {
    if (tab === "devices") void loadSessions();
  }, [tab, loadSessions]);

  const profile: Profile = {
    ...member,
    employerName: "",
    payday: null,
    monthlySalary: zero,
  };

  async function save(values: FormValues) {
    if (!user) return;
    setErrors(undefined);
    if (tab === "salary") return show({ tone: "info", title: notLive });
    if (tab === "security" && text(values, "newPassword") !== text(values, "confirmPassword"))
      return setErrors({ confirmPassword: "The passwords don't match." });
    setSubmitting(true);
    try {
      if (tab === "security") {
        await user.updatePassword({
          currentPassword: text(values, "currentPassword"),
          newPassword: text(values, "newPassword"),
        });
        show({ tone: "success", title: "Password updated" });
      } else {
        await user.update({ firstName: text(values, "firstName"), lastName: text(values, "lastName") });
        show({ tone: "success", title: "Profile saved" });
        router.refresh();
      }
    } catch (error) {
      const outcome = describe(error);
      // Clerk calls the new password plain "password"; on this form it is the newPassword field.
      const fieldErrors = outcome.errors?.password
        ? { ...outcome.errors, newPassword: outcome.errors.password }
        : outcome.errors;
      setErrors(fieldErrors);
      if (outcome.message) show({ tone: "danger", title: outcome.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <SettingsScreen
        tier={tier}
        photoUploading={photoUploading}
        onPhotoChange={async (file) => {
          setPhotoUploading(true);
          try {
            const token = await getToken();
            if (!token) throw new Error("Your session has ended. Please sign in again.");
            await uploadPhoto(file, token);
            show({ tone: "success", title: "Photo updated" });
            router.refresh();
          } catch (error) {
            show({ tone: "danger", title: error instanceof Error ? error.message : "Upload failed." });
          } finally {
            setPhotoUploading(false);
          }
        }}
        profile={profile}
        salaryAccount={account}
        wallets={empty}
        devices={{ data: sessions.map((item) => toDevice(item, session?.id)), nextCursor: null }}
        tab={tab}
        onTabChange={setTab}
        onRevoke={async (id) => {
          await sessions.find((item) => item.id === id)?.revoke();
          await loadSessions();
          show({ tone: "success", title: "Device signed out" });
        }}
        preferences={preferences}
        onPreferenceChange={(key, checked) => setPreferences({ ...preferences, [key]: checked })}
        openAccount={openAccount}
        onAccountChange={setOpenAccount}
        onSubmit={save}
        submitting={submitting}
        {...(errors ? { errors } : {})}
      />
      {notice}
    </>
  );
}
