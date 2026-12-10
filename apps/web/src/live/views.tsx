"use client";

import { useAuth, useClerk, useSession, useUser } from "@clerk/nextjs";
import type { SessionWithActivitiesResource } from "@clerk/nextjs/types";
import type { KycState, SetupState } from "@paysplit/contracts";
import type { CursorPage, Money } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { describe } from "@/auth/auth-flow";
import type { Account, Transaction, Wallet } from "@/screens/fixtures";
import type { KycIdentityMethod } from "@/screens/kyc-nigeria-form";
import { type LedgerFilter, ReceiptScreen, TransactionsScreen } from "@/screens/ledger";
import { KycScreen, type KycStage } from "@/screens/onboarding";
import { AnalyticsScreen, type DashboardData, DashboardScreen } from "@/screens/overview";
import { type Device, type Profile, SettingsScreen, type SettingsTab } from "@/screens/settings";
import type { FormValues } from "@/screens/shared";
import type { Member } from "./account";
import { ApiError } from "./api";
import { type CameraHandle, LiveCamera } from "./camera";
import { kycApi, type LivenessChallenge } from "./kyc-api";
import { exportAll, TestSalary } from "./money-actions";
import { useNotice } from "./notice";
import { uploadPhoto } from "./photo";
import { moneyApi, saveUsername, splitApi } from "./split-api";
import { toTransaction } from "./split-data";

const zero = { amountMinor: 0, currency: "NGN" } as const;

/** A name starting with = + - or @ would run as a formula when the file is opened in a spreadsheet. */
const asText = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

function exportCsv(rows: readonly Transaction[]) {
  const cells = [
    ["Reference", "Destination", "Category", "Date", "Status", "Amount minor", "Currency"],
    ...rows.map((row) => [
      row.reference,
      asText(row.destination),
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

export function LiveDashboard({
  data,
  testSalary,
}: {
  data: DashboardData;
  /** Test mode only: what to suggest as the amount. */
  testSalary?: Money | undefined;
}) {
  const { signOut } = useClerk();
  const { getToken } = useAuth();
  return (
    <DashboardScreen
      data={data}
      accountAction={testSalary ? <TestSalary suggested={testSalary} /> : null}
      onReadNotification={(id) =>
        void getToken()
          .then((token) => moneyApi.readNotification(token, id))
          .catch(() => undefined)
      }
      onExport={() => exportCsv(data.transactions.data)}
      onSignOut={() => signOut({ redirectUrl: "/sign-in" })}
    />
  );
}

export function LiveAnalytics({ data }: { data: DashboardData }) {
  return <AnalyticsScreen data={data} onExport={() => exportCsv(data.transactions.data)} />;
}

type Rows = CursorPage<Transaction>;

export function LiveTransactions({ initial }: { initial: Rows }) {
  const { getToken } = useAuth();
  const [notice, show] = useNotice();
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [search, setSearch] = useState("");
  // null shows the first page the server sent, which is also what a refresh updates.
  const [found, setFound] = useState<Rows | null>(null);
  const rows = found ?? initial;
  const term = search.trim();

  const fetchPage = useCallback(
    async (cursor?: string | null): Promise<Rows> => {
      const query = new URLSearchParams();
      if (filter !== "all") query.set("type", filter);
      if (term) query.set("search", term);
      if (cursor) query.set("cursor", cursor);
      const page = await moneyApi.transactions(await getToken(), query);
      return { data: page.data.map(toTransaction), nextCursor: page.nextCursor };
    },
    [filter, term, getToken],
  );
  const failed = useCallback(
    (err: unknown) =>
      show({ tone: "danger", title: err instanceof Error ? err.message : "Something went wrong." }),
    [show],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new first page means something changed, so search again
  useEffect(() => {
    if (filter === "all" && !term) return setFound(null);
    let current = true;
    const timer = setTimeout(() => {
      fetchPage()
        .then((page) => current && setFound(page))
        .catch((err) => current && failed(err));
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [filter, term, fetchPage, failed, initial]);

  return (
    <>
      <TransactionsScreen
        transactions={rows}
        onExport={() => void exportAll(rows, fetchPage).then(exportCsv).catch(failed)}
        filter={filter}
        search={search}
        onFilterChange={setFilter}
        onSearchChange={setSearch}
        onLoadMore={() =>
          void fetchPage(rows.nextCursor)
            .then((next) => setFound({ ...next, data: [...rows.data, ...next.data] }))
            .catch(failed)
        }
      />
      {notice}
    </>
  );
}

export function LiveReceipt({ transaction, transactions }: { transaction: Transaction; transactions: Rows }) {
  const router = useRouter();
  return (
    <ReceiptScreen
      transactions={transactions}
      transaction={transaction}
      open
      onClose={() => router.push("/transactions")}
      onExport={() => exportCsv([transaction])}
    />
  );
}

/** The screen stage for the API's next step. */
export function kycStageFor(state: KycState): KycStage {
  if (state.nextStep === "profile") return "profile";
  if (state.nextStep === "identity") return "nigeria";
  if (state.nextStep === "approved") return "approved";
  return "liveness";
}
const countryCodes: Record<string, string> = {
  Nigeria: "NG",
  Ghana: "GH",
  "United Kingdom": "GB",
  "United States": "US",
};
/** Dojah's published sandbox IDs. Any other number is "not found" there. */
const sandboxIds = { BVN: "22222222222", NIN: "70123456789" };
const kycBack: Partial<Record<KycStage, KycStage>> = {
  nigeria: "profile",
  international: "profile",
  liveness: "nigeria",
};

export function LiveKyc({ initial, loadError }: { initial: KycState | null; loadError?: string }) {
  const router = useRouter();
  const { getToken } = useAuth();
  const [state, setState] = useState(initial);
  const [stage, setStage] = useState<KycStage>(initial ? kycStageFor(initial) : "profile");
  const [identityMethod, setIdentityMethod] = useState<KycIdentityMethod>(
    initial?.method === "nin" ? "NIN" : "BVN",
  );
  const [submitting, setSubmitting] = useState(false);
  const [challenge, setChallenge] = useState<LivenessChallenge | null>(null);
  const frames = useRef<Blob[]>([]);
  const camera = useRef<CameraHandle>(null);
  const [notice, show] = useNotice();
  const fail = useCallback((message: string) => show({ tone: "danger", title: message }), [show]);
  useEffect(() => {
    if (loadError) fail(loadError);
    else if (initial?.reason) show({ tone: "info", title: initial.reason });
  }, [loadError, initial, fail, show]);

  /** Runs one API step; shows the reason when the member has something to fix. */
  async function run(step: (token: string | null) => Promise<KycState>) {
    setSubmitting(true);
    try {
      const next = await step(await getToken());
      setState(next);
      setStage(kycStageFor(next));
      if (next.status === "approved") router.refresh();
      else if (next.reason)
        show({ tone: next.status === "pending_review" ? "info" : "danger", title: next.reason });
      return next;
    } catch (err) {
      fail(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      return null;
    } finally {
      setSubmitting(false);
    }
  }

  async function capture() {
    if (!challenge) {
      setSubmitting(true);
      try {
        setChallenge(await kycApi.challenge(await getToken()));
        frames.current = [];
      } catch (err) {
        fail(err instanceof Error ? err.message : "We couldn't start the face check.");
      } finally {
        setSubmitting(false);
      }
      return;
    }
    const frame = await camera.current?.capture();
    if (!frame) return fail("Your camera isn't ready yet. Allow camera access and try again.");
    frames.current.push(frame);
    if (frames.current.length < challenge.prompts.length) {
      setChallenge({ ...challenge }); // shows the next instruction
      return;
    }
    const sent = frames.current;
    frames.current = [];
    setChallenge(null);
    await run((token) => kycApi.liveness(token, sent));
  }

  const inReview = state?.nextStep === "review" || state?.nextStep === "rejected";
  const prompt = challenge?.prompts[frames.current.length];
  return (
    <>
      <KycScreen
        stage={stage}
        phoneHint={state?.maskedPhone ?? "your phone"}
        identityMethod={identityMethod}
        testNumbers={state?.sandbox ? sandboxIds : undefined}
        codeSent={false}
        onStageChange={setStage}
        onPrevious={() => {
          setChallenge(null);
          setStage(kycBack[stage] ?? stage);
        }}
        onSkip={() => router.push("/dashboard")}
        onResend={() => undefined}
        onSubmit={({ country, phoneNumber, identityMethod: method, identityNumber }) => {
          if (stage === "profile" && typeof country === "string" && typeof phoneNumber === "string") {
            const code = countryCodes[country];
            if (code !== "NG")
              return fail("PaySplit verifies Nigerian identities for now. International ID is coming soon.");
            return void run((token) => kycApi.profile(token, { country: code, phoneNumber }));
          }
          if (
            stage === "nigeria" &&
            (method === "BVN" || method === "NIN") &&
            typeof identityNumber === "string"
          ) {
            setIdentityMethod(method);
            return void run((token) =>
              kycApi.identity(token, { method: method === "BVN" ? "bvn" : "nin", number: identityNumber }),
            );
          }
          if (stage === "international")
            fail("International ID is coming soon. Use your BVN or NIN for now.");
        }}
        camera={stage === "liveness" && !inReview ? <LiveCamera ref={camera} onError={fail} /> : undefined}
        livenessPrompt={
          inReview
            ? (state?.reason ?? "A person is reviewing your verification.")
            : prompt
              ? `${prompt.text} (${frames.current.length + 1} of ${challenge?.prompts.length})`
              : "Keep your face within the frame, in good light, and follow the instructions."
        }
        captureLabel={inReview ? "Back to dashboard" : challenge ? "Take shot" : "Start face check"}
        onCapture={() => (inReview ? router.push("/dashboard") : void capture())}
        onClose={() => router.push("/setup")}
        submitting={submitting}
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
  username,
  account,
  salarySource,
  wallets,
  initial,
  tier,
}: {
  member: Member;
  username: string;
  account: Account;
  salarySource: SetupState["salarySource"];
  wallets: Wallet[];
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
    employerName: salarySource?.employerName ?? "",
    payday: salarySource?.payday ?? null,
    monthlySalary: salarySource?.monthlySalary ?? zero,
  };

  async function save(values: FormValues) {
    if (!user) return;
    setErrors(undefined);
    if (tab === "security" && text(values, "newPassword") !== text(values, "confirmPassword"))
      return setErrors({ confirmPassword: "The passwords don't match." });
    setSubmitting(true);
    try {
      if (tab === "salary") {
        const { monthlySalary } = values;
        await splitApi.salarySource(await getToken(), {
          employerName: text(values, "employerName"),
          monthlySalary:
            typeof monthlySalary === "object" && "amountMinor" in monthlySalary ? monthlySalary : zero,
          payday: Number(values.payday),
        });
        show({ tone: "success", title: "Salary details saved" });
        router.refresh();
      } else if (tab === "security") {
        await user.updatePassword({
          currentPassword: text(values, "currentPassword"),
          newPassword: text(values, "newPassword"),
        });
        show({ tone: "success", title: "Password updated" });
      } else {
        const chosen = text(values, "username");
        if (chosen && chosen !== username) await saveUsername(await getToken(), chosen);
        await user.update({ firstName: text(values, "firstName"), lastName: text(values, "lastName") });
        show({ tone: "success", title: "Profile saved" });
        router.refresh();
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fields);
        return show({ tone: "danger", title: error.message });
      }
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
        wallets={{ data: wallets, nextCursor: null }}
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
