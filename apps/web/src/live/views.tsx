"use client";

import { useAuth, useClerk, useSession, useUser } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import type { SessionWithActivitiesResource } from "@clerk/nextjs/types";
import type { KycState, MoneySummary, NotificationPreferences, SetupState } from "@paysplit/contracts";
import type { CursorPage } from "@paysplit/ui";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { describe } from "@/auth/auth-flow";
import type { Account, Transaction, Wallet } from "@/screens/fixtures";
import type { KycIdentityMethod } from "@/screens/kyc-nigeria-form";
import { type LedgerFilter, ReceiptModal, ReceiptScreen, TransactionsScreen } from "@/screens/ledger";
import { KycScreen, type KycStage } from "@/screens/onboarding";
import { AnalyticsScreen, type DashboardData, DashboardScreen } from "@/screens/overview";
import {
  type Device,
  type Profile,
  type ProfileSection,
  SettingsScreen,
  type SettingsTab,
} from "@/screens/settings";
import type { FormValues } from "@/screens/shared";
import type { Member } from "./account";
import { ApiError } from "./api";
import { type CameraHandle, LiveCamera } from "./camera";
import { useConfirmIdentity } from "./confirm-identity";
import { kycApi, type LivenessChallenge } from "./kyc-api";
import { RunNow, SendMoney, TestSalary } from "./money-actions";
import { useNotice } from "./notice";
import { usePaymentPin } from "./payment-pin";
import { uploadPhoto } from "./photo";
import { moneyApi, savePreferences, saveUsername, splitApi } from "./split-api";
import { toTransaction } from "./split-data";
import { useStatement } from "./statement";
import { useTwoFactor } from "./two-factor";

const zero = { amountMinor: 0, currency: "NGN" } as const;

export function LiveDashboard({
  data,
  testSalary,
  runNow,
  verified = false,
}: {
  data: DashboardData;
  /** Money can move only once identity is verified. */
  verified?: boolean;
  /** Test mode only. */
  testSalary?: boolean;
  runNow?: MoneySummary["runNow"];
}) {
  const { signOut } = useClerk();
  const { getToken } = useAuth();
  const router = useRouter();
  const [notice, show] = useNotice();
  const [statement, exportStatement] = useStatement();
  async function saveRead(save: (token: string | null) => Promise<unknown>) {
    try {
      await save(await getToken());
      // So the number is still right after leaving this page and coming back.
      router.refresh();
    } catch (err) {
      show({ tone: "danger", title: "Couldn't mark it as read. Please try again." });
      throw err;
    }
  }
  return (
    <>
      <DashboardScreen
        data={data}
        runRules={runNow?.parts.length || runNow?.tooSmall.length ? <RunNow plan={runNow} /> : null}
        {...(data.salaryAccount.status === "active"
          ? {
              accountAction: (close) => (
                <>
                  {testSalary ? <TestSalary received={data.received} onSent={close} /> : null}
                  <SendMoney locked={!verified} />
                </>
              ),
            }
          : {})}
        onReadNotification={(id) => saveRead((token) => moneyApi.readNotification(token, id))}
        onReadAllNotifications={(upTo) => saveRead((token) => moneyApi.readNotifications(token, upTo))}
        onExport={exportStatement}
        onSignOut={() => signOut({ redirectUrl: "/sign-in" })}
      />
      {statement}
      {notice}
    </>
  );
}

export function LiveAnalytics({ data }: { data: DashboardData }) {
  const [statement, exportStatement] = useStatement();
  return (
    <>
      <AnalyticsScreen data={data} onExport={exportStatement} />
      {statement}
    </>
  );
}

type Rows = CursorPage<Transaction>;

export function LiveTransactions({ initial }: { initial: Rows }) {
  const { getToken } = useAuth();
  const [notice, show] = useNotice();
  const [statement, exportStatement] = useStatement();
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
        onExport={exportStatement}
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
      {statement}
      {notice}
    </>
  );
}

function useReceiptDownload(): [notice: ReactNode, download: (transaction: Transaction) => void] {
  const { getToken } = useAuth();
  const [notice, show] = useNotice();
  const download = (transaction: Transaction) =>
    void getToken()
      .then((token) => moneyApi.receipt(token, transaction))
      .then(() => show({ tone: "success", title: "Receipt downloaded" }))
      .catch((error) =>
        show({ tone: "danger", title: error instanceof Error ? error.message : "Something went wrong." }),
      );
  return [notice, download];
}

/** The receipt over whichever page the member opened it from. Closing it goes back to that page, unchanged. */
export function LiveReceiptOverlay({
  id,
  transaction,
  message,
}: {
  id?: string;
  transaction?: Transaction | undefined;
  message?: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const [notice, download] = useReceiptDownload();
  return (
    <>
      <ReceiptModal
        transaction={transaction}
        message={message}
        // With an id this follows the loading window, which has already faded in.
        still={Boolean(id)}
        // Next.js keeps this mounted after moving to another page, so the address decides if it shows.
        open={id ? path === `/transactions/${id}` : path.startsWith("/transactions/")}
        onClose={() => router.back()}
        onExport={transaction && (() => download(transaction))}
      />
      {notice}
    </>
  );
}

/** The receipt as its own page, for a link opened directly or a refresh. */
export function LiveReceipt({ transaction, transactions }: { transaction: Transaction; transactions: Rows }) {
  const router = useRouter();
  const [notice, download] = useReceiptDownload();
  return (
    <>
      <ReceiptScreen
        transactions={transactions}
        transaction={transaction}
        open
        onClose={() => router.push("/transactions")}
        onExport={() => download(transaction)}
      />
      {notice}
    </>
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
      say(""); // Phones only allow speech that starts from a tap, so open the voice now for the instructions to come.
      camera.current?.start(); // and iPhones in Low Power Mode only play the camera after a tap.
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
    if (!frame)
      return fail(
        "The camera picture wasn't live, so this shot wasn't taken. If you see a play button, tap the picture, then take this shot again.",
      );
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
  // Read each instruction aloud, so the member can keep looking at the camera.
  useEffect(() => {
    if (prompt) say(prompt.text);
  }, [prompt]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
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
        onClose={() => router.push(state?.status === "approved" ? "/setup" : "/dashboard")}
        submitting={submitting}
      />
      {notice}
    </>
  );
}

/** Speaks with the browser's own voice. Does nothing where the browser has none. */
function say(words: string) {
  const voice = typeof window === "undefined" ? undefined : window.speechSynthesis;
  if (!voice) return;
  voice.cancel();
  const line = new SpeechSynthesisUtterance(words);
  line.lang = "en-GB";
  line.rate = 0.95;
  voice.speak(line);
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
  notifications,
  account,
  salarySource,
  wallets,
  initial,
  section,
  tier,
  twoFactorOn,
}: {
  member: Member;
  username: string;
  notifications: NotificationPreferences;
  account: Account;
  salarySource: SetupState["salarySource"];
  wallets: Wallet[];
  initial: SettingsTab;
  section: ProfileSection | undefined;
  tier: string;
  twoFactorOn: boolean;
}) {
  const router = useRouter();
  const { user } = useUser();
  const { getToken } = useAuth();
  const [photoUploading, setPhotoUploading] = useState(false);
  const { session } = useSession();
  const [tab, setTab] = useState(initial);
  const [openAccount, setOpenAccount] = useState(false);
  const [preferences, setPreferences] = useState(notifications);
  const [sessions, setSessions] = useState<SessionWithActivitiesResource[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>();
  const [submitting, setSubmitting] = useState(false);
  const [notice, show] = useNotice();
  const [confirmIdentity, guard] = useConfirmIdentity();
  const [twoFactor, twoFactorCode] = useTwoFactor(twoFactorOn, guard);
  const [paymentPinDialog, , openPaymentPin] = usePaymentPin(() => {
    show({ tone: "success", title: "Payment PIN saved" });
  });

  const loadSessions = useCallback(async () => {
    // Clerk keeps the first list it loads, so devices signed out since then are still in it.
    if (user) setSessions((await user.getSessions()).filter((item) => item.status === "active"));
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

  /** Shows the change at once, and puts the switch back if it couldn't be saved. */
  async function choose(key: string, checked: boolean) {
    setPreferences((now) => ({ ...now, [key]: checked }));
    try {
      await savePreferences(await getToken(), { [key]: checked });
    } catch (error) {
      setPreferences((now) => ({ ...now, [key]: !checked }));
      show({ tone: "danger", title: error instanceof Error ? error.message : "Something went wrong." });
    }
  }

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
        await guard(() =>
          user.updatePassword({
            currentPassword: text(values, "currentPassword"),
            newPassword: text(values, "newPassword"),
          }),
        );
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
        section={section}
        onTabChange={setTab}
        onRevoke={async (id) => {
          const device = sessions.find((item) => item.id === id);
          if (device)
            await guard(() => device.revoke()).catch((error) => {
              throw new Error(
                isClerkAPIResponseError(error)
                  ? describe(error).message
                  : error instanceof Error
                    ? error.message
                    : "Something went wrong.",
              );
            });
          setSessions((now) => now.filter((item) => item.id !== id));
          show({ tone: "success", title: "Device signed out" });
        }}
        preferences={preferences}
        onPreferenceChange={(key, checked) => void choose(key, checked)}
        openAccount={openAccount}
        onAccountChange={setOpenAccount}
        onSubmit={save}
        submitting={submitting}
        securitySettings={{ twoFactor }}
        {...(member.onboarding === "verified" ? { onPaymentPin: openPaymentPin } : {})}
        {...(errors ? { errors } : {})}
      />
      {twoFactorCode}
      {paymentPinDialog}
      {confirmIdentity}
      {notice}
    </>
  );
}
