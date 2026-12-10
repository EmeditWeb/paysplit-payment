"use client";

import { Button, Modal, Select } from "@paysplit/ui";
import { useState } from "react";
import { AuthScreen } from "@/screens/auth";
import {
  type BiometricDevice,
  type BiometricDeviceAction,
  BiometricsScreen,
  type BiometricsScreenProps,
} from "@/screens/biometrics-screen";
import { page, profile, salaryAccount } from "@/screens/fixtures";
import { ConfirmIdentityWindow, type ConfirmMethod, type SignInMethod } from "@/screens/security-challenges";
import type { SecurityFeedback } from "@/screens/security-ui";
import { SettingsScreen, type SettingsTab } from "@/screens/settings";
import { ThemeToggle } from "@/screens/theme-toggle";
import { TwoFactorScreen, type TwoFactorScreenProps, type TwoFactorView } from "@/screens/two-factor-screen";

const groups = {
  profile: { label: "Profile security entry points", views: ["Profile and Settings"] },
  totp: {
    label: "Two-factor settings",
    views: [
      "Off",
      "QR and setup key",
      "Authenticator code",
      "Backup codes",
      "On",
      "Confirm new codes",
      "Confirm turn off",
      "Replacement backup codes",
    ],
  },
  devices: {
    label: "Biometric devices",
    views: ["Empty", "Devices", "Unsupported", "Checking support", "Rename", "Confirm removal"],
  },
  login: {
    label: "Sign in",
    views: [
      "Fingerprint or face button",
      "Unsupported device",
      "Authenticator challenge",
      "Backup code challenge",
      "Checking support",
    ],
  },
  confirm: {
    label: "Confirm it’s you",
    views: [
      "Password",
      "Email code",
      "Authenticator code",
      "Backup code",
      "Fingerprint or face",
      "Choose a method",
    ],
  },
};
type Group = keyof typeof groups;
const phases = ["ready", "loading", "error", "success", "cancelled"] as const;
const checks: readonly ConfirmMethod[] = ["password", "email_code", "totp", "backup_code", "biometrics"];
const sampleDevices: readonly BiometricDevice[] = [
  {
    id: "phone",
    name: "My phone",
    addedAt: "2026-12-03T10:00:00Z",
    lastUsedAt: "2026-12-09T16:00:00Z",
    current: true,
  },
  { id: "laptop", name: "Home laptop", addedAt: "2026-12-06T14:30:00Z", lastUsedAt: null },
];
const codes = [
  "DEMO-7231",
  "DEMO-6283",
  "DEMO-1754",
  "DEMO-3816",
  "DEMO-5642",
  "DEMO-2179",
  "DEMO-7846",
  "DEMO-9463",
];
const replacementCodes = [
  "DEMO-4513",
  "DEMO-5176",
  "DEMO-3862",
  "DEMO-5337",
  "DEMO-9255",
  "DEMO-4296",
  "DEMO-9264",
  "DEMO-8332",
];

function PreviewQr() {
  return (
    <div
      role="img"
      aria-label="Sample QR placeholder, not scannable"
      className="grid justify-items-center gap-2 text-xs text-gray-700"
    >
      <span
        aria-hidden="true"
        className="grid size-20 grid-cols-2 grid-rows-2 gap-1 rounded border-2 border-black p-1"
      >
        <span className="border-4 border-black" />
        <span className="border-4 border-black" />
        <span className="border-4 border-black" />
        <span className="bg-black" />
      </span>
      <span aria-hidden="true" className="text-black">
        Sample QR
      </span>
    </div>
  );
}

const setupView: TwoFactorView = { step: "setup", setupKey: "DEMO 4XW3 5AZ2 6DRE", qrCode: <PreviewQr /> };
const backupView = (source: "setup" | "refresh"): TwoFactorView => ({
  step: "backup",
  codes: source === "setup" ? codes : replacementCodes,
  source,
});

function Experience({
  group,
  index,
  initialFeedback,
}: {
  group: Group;
  index: number;
  initialFeedback: SecurityFeedback | undefined;
}) {
  const [open, setOpen] = useState(true);
  const [feedback, setFeedback] = useState(initialFeedback);
  const [tab, setTab] = useState<SettingsTab>("profile");
  const [account, setAccount] = useState(false);
  const [view, setView] = useState<TwoFactorView>(() =>
    group === "totp"
      ? ([
          { step: "off" },
          setupView,
          { step: "code" },
          backupView("setup"),
          { step: "on" },
          { step: "confirm-refresh" },
          { step: "confirm-disable" },
          backupView("refresh"),
        ][index] as TwoFactorView)
      : { step: "off" },
  );
  const [devices, setDevices] = useState<readonly BiometricDevice[]>(
    group === "devices" && [1, 4, 5].includes(index) ? sampleDevices : [],
  );
  const [action, setAction] = useState<BiometricDeviceAction | null>(
    group === "devices" && index === 4
      ? { type: "rename", deviceId: "phone" }
      : group === "devices" && index === 5
        ? { type: "remove", deviceId: "laptop" }
        : null,
  );
  const [challenge, setChallenge] = useState<SignInMethod | null>(
    group === "login" && index === 2 ? "totp" : group === "login" && index === 3 ? "backup_code" : null,
  );
  const [method, setMethod] = useState<ConfirmMethod | null>(checks[index] ?? null);
  const show = (status: SecurityFeedback["status"], message: string) => setFeedback({ status, message });
  const move = (next: TwoFactorView) => {
    setFeedback(undefined);
    setView(next);
  };
  const close = () => setOpen(false);
  const nextChallenge = (next: SignInMethod | null) => {
    setFeedback(undefined);
    setChallenge(next);
  };
  const twoFactor: TwoFactorScreenProps = {
    view,
    ...(feedback ? { feedback } : {}),
    onStart: () => move(setupView),
    onContinueSetup: () => move({ step: "code" }),
    onVerifyCode: (code) =>
      code === "123456" ? move(backupView("setup")) : show("error", "For this preview, use 123456."),
    onCopy: (value) => {
      const copy = navigator.clipboard?.writeText(value);
      if (!copy) return show("error", "Clipboard access is unavailable in this browser.");
      void copy.then(
        () => show("success", "Copied."),
        () => show("error", "Couldn’t copy. Select the text to copy it manually."),
      );
    },
    onDownloadCodes: (items) => {
      const url = URL.createObjectURL(new Blob([items.join("\n")], { type: "text/plain" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "paysplit-sample-backup-codes.txt";
      link.click();
      URL.revokeObjectURL(url);
      show("success", "Sample codes downloaded.");
    },
    onDone: () => {
      setView({ step: "on" });
      show("success", "Backup codes saved in this preview.");
    },
    onRequestNewCodes: () => move({ step: "confirm-refresh" }),
    onConfirmNewCodes: () => move(backupView("refresh")),
    onRequestDisable: () => move({ step: "confirm-disable" }),
    onConfirmDisable: () => {
      setView({ step: "off" });
      show("success", "Two-factor authentication turned off in this preview.");
    },
    onBack: () => {
      if (view.step === "code") move(setupView);
      else {
        setView({ step: view.step === "setup" ? "off" : "on" });
        show("cancelled", "No changes made.");
      }
    },
  };
  const bio: BiometricsScreenProps = {
    support:
      group === "devices" && index === 2
        ? "unsupported"
        : group === "devices" && index === 3
          ? "checking"
          : "supported",
    devices,
    action,
    ...(feedback ? { feedback } : {}),
    onAddDevice: () => {
      setDevices(sampleDevices);
      show("success", "Sample device added.");
    },
    onRequestRename: (deviceId) => {
      setFeedback(undefined);
      setAction({ type: "rename", deviceId });
    },
    onRename: (deviceId, name) => {
      setDevices((items) => items.map((item) => (item.id === deviceId ? { ...item, name } : item)));
      setAction(null);
      show("success", "Device name saved in this preview.");
    },
    onRequestRemove: (deviceId) => {
      setFeedback(undefined);
      setAction({ type: "remove", deviceId });
    },
    onRemove: (deviceId) => {
      setDevices((items) => items.filter(({ id }) => id !== deviceId));
      setAction(null);
      show("success", "Sample device removed.");
    },
    onCancelAction: () => {
      setAction(null);
      show("cancelled", "No changes made.");
    },
  };

  if (group === "profile") {
    return (
      <SettingsScreen
        profile={profile}
        salaryAccount={salaryAccount}
        wallets={page([])}
        devices={page([])}
        tab={tab}
        onTabChange={setTab}
        onRevoke={() => undefined}
        preferences={{}}
        onPreferenceChange={() => undefined}
        tier="Tier 1"
        photoUploading={false}
        onPhotoChange={() => undefined}
        openAccount={account}
        onAccountChange={setAccount}
        submitting={false}
        onSubmit={() => undefined}
        securitySettings={{ twoFactor, biometrics: bio }}
      />
    );
  }
  if (!open) return <Button onClick={() => setOpen(true)}>Open preview</Button>;
  if (group === "login") {
    return (
      <AuthScreen
        flow="sign-in"
        submitting={false}
        onClose={close}
        onResend={() => undefined}
        onSubmit={() => nextChallenge("totp")}
        biometricSignIn={{
          support: index === 1 ? "unsupported" : index === 4 ? "checking" : "supported",
          ...(feedback ? { feedback } : {}),
          onSignIn: () => show("success", "Fingerprint or face sign-in completed in this preview."),
          onCancel: () => show("cancelled", "Sign-in cancelled."),
        }}
        {...(challenge
          ? {
              signInChallenge: {
                method: challenge,
                ...(feedback ? { feedback } : {}),
                onMethodChange: nextChallenge,
                onVerify: () => show("success", "Code verified in this preview."),
                onBack: () => nextChallenge(null),
                onDone: close,
              },
            }
          : {})}
      />
    );
  }
  if (group === "confirm") {
    return (
      <ConfirmIdentityWindow
        open
        method={method}
        availableMethods={checks}
        {...(feedback ? { feedback } : {})}
        onVerify={() => show("success", "Identity confirmed in this preview.")}
        onChangeMethod={(next) => {
          setFeedback(undefined);
          setMethod(next);
        }}
        onRetry={() => {
          setFeedback(undefined);
          setMethod("password");
        }}
        onCancel={close}
        onDone={close}
      />
    );
  }
  return (
    <Modal open onClose={close} title={groups[group].label} mobilePage mobileToolbar width={500}>
      {group === "totp" ? <TwoFactorScreen {...twoFactor} /> : <BiometricsScreen {...bio} />}
    </Modal>
  );
}

export function SecurityPreview({ screen, view, state }: { screen?: string; view?: string; state?: string }) {
  const [group, setGroup] = useState<Group>(
    screen && Object.hasOwn(groups, screen) ? (screen as Group) : "totp",
  );
  const [index, setIndex] = useState(() => {
    const number = Number(view ?? 0);
    return Number.isInteger(number) && number >= 0 && number < groups[group].views.length ? number : 0;
  });
  const [phase, setPhase] = useState<(typeof phases)[number]>(
    phases.find((item) => item === state) ?? "ready",
  );
  const [active, setActive] = useState(Boolean(screen));
  return (
    <>
      <main className="mx-auto grid max-w-3xl gap-4 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">Security screen review</h1>
          <ThemeToggle />
        </div>
        <p className="text-sm text-field-hint">
          Try the PaySplit security screens with sample data. No account or device settings are changed.
        </p>
        <form
          className="grid gap-3 rounded-2xl border border-border bg-surface p-4"
          onSubmit={(event) => {
            event.preventDefault();
            setActive(true);
          }}
        >
          <Select
            label="Screen"
            value={group}
            options={Object.entries(groups).map(([value, item]) => ({ value, label: item.label }))}
            onChange={(event) => {
              setActive(false);
              setIndex(0);
              setGroup(event.currentTarget.value as Group);
            }}
          />
          <Select
            label="View"
            value={String(index)}
            options={groups[group].views.map((label, i) => ({ label, value: String(i) }))}
            onChange={(event) => {
              setActive(false);
              setIndex(Number(event.currentTarget.value));
            }}
          />
          <Select
            label="Operation state"
            value={phase}
            options={phases.map((value) => ({ value, label: value[0]?.toUpperCase() + value.slice(1) }))}
            onChange={(event) => {
              setActive(false);
              setPhase(event.currentTarget.value as typeof phase);
            }}
          />
          <Button type="submit">Show screen</Button>
        </form>
        {active && group !== "profile" ? (
          <Experience
            key={`${group}:${index}:${phase}`}
            group={group}
            index={index}
            initialFeedback={phase === "ready" ? undefined : { status: phase }}
          />
        ) : null}
      </main>
      {active && group === "profile" ? (
        <Experience
          key={phase}
          group={group}
          index={index}
          initialFeedback={phase === "ready" ? undefined : { status: phase }}
        />
      ) : null}
    </>
  );
}
