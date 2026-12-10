"use client";

import { Button, Checkbox, StatusBadge } from "@paysplit/ui";
import { type ReactNode, useState } from "react";
import {
  SecurityCodeForm,
  type SecurityFeedback,
  SecurityHeading,
  SecurityNotice,
  securityActions,
  securityOutline,
} from "./security-ui";

export type TwoFactorView =
  | { step: "off" | "code" | "on" | "confirm-refresh" | "confirm-disable" }
  | { step: "setup"; setupKey: string; qrCode?: ReactNode }
  | { step: "backup"; codes: readonly string[]; source: "setup" | "refresh" };

export type TwoFactorScreenProps = {
  view: TwoFactorView;
  feedback?: SecurityFeedback;
  onStart: () => void;
  onContinueSetup: () => void;
  onVerifyCode: (code: string) => void;
  onCopy: (value: string) => void;
  onDownloadCodes: (codes: readonly string[]) => void;
  onDone: () => void;
  onRequestNewCodes: () => void;
  onConfirmNewCodes: () => void;
  onRequestDisable: () => void;
  onConfirmDisable: () => void;
  onBack: () => void;
};

function BackupCodes({
  codes,
  busy,
  onCopy,
  onDownload,
  onDone,
}: {
  codes: readonly string[];
  busy: boolean;
  onCopy: TwoFactorScreenProps["onCopy"];
  onDownload: TwoFactorScreenProps["onDownloadCodes"];
  onDone: () => void;
}) {
  const [savedCodes, setSavedCodes] = useState<readonly string[] | null>(null);
  const saved =
    savedCodes?.length === codes.length && codes.every((code, index) => code === savedCodes[index]);
  return (
    <>
      <p className="text-sm text-field-hint">
        Save these codes somewhere private. Each code works once if you lose access to your authenticator app.
      </p>
      <ul
        aria-label="Backup codes"
        className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-canvas p-3"
      >
        {codes.map((code) => (
          <li key={code} className="text-center font-mono text-sm font-medium [overflow-wrap:anywhere]">
            {code}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          className={securityOutline}
          disabled={busy || !codes.length}
          onClick={() => onCopy(codes.join("\n"))}
        >
          Copy codes
        </Button>
        <Button
          variant="outline"
          className={securityOutline}
          disabled={busy || !codes.length}
          onClick={() => onDownload(codes)}
        >
          Download
        </Button>
      </div>
      <div className="flex min-h-12 items-center">
        <Checkbox
          label="I have saved these"
          checked={saved}
          disabled={busy || !codes.length}
          onChange={(event) => setSavedCodes(event.currentTarget.checked ? codes : null)}
        />
      </div>
      <Button disabled={!saved || !codes.length || busy} onClick={onDone}>
        Done
      </Button>
    </>
  );
}

const stepTitles = {
  off: "Protect your account",
  setup: "Set up your authenticator app",
  code: "Enter your authenticator code",
  backup: "Save your backup codes",
  on: "Your account has extra protection",
  "confirm-refresh": "Replace your backup codes?",
  "confirm-disable": "Turn off two-factor authentication?",
};

export function TwoFactorScreen({ view, feedback, ...actions }: TwoFactorScreenProps) {
  const busy = feedback?.status === "loading";
  const { step } = view;
  const progress =
    step === "setup" ? 1 : step === "code" ? 2 : step === "backup" && view.source === "setup" ? 3 : null;
  return (
    <div className="grid min-w-0 gap-4">
      {progress ? (
        <ol aria-label={`Setup progress: step ${progress} of 3`} className="grid grid-cols-3 gap-2">
          {["Set up app", "Verify code", "Save codes"].map((label, index) => (
            <li
              key={label}
              aria-current={index + 1 === progress ? "step" : undefined}
              className={`grid gap-1.5 text-xs ${index + 1 <= progress ? "text-primary-700" : "text-field-hint"}`}
            >
              <span
                aria-hidden="true"
                className={`h-1 rounded-full ${index + 1 <= progress ? "bg-primary-500" : "bg-border"}`}
              />
              {label}
            </li>
          ))}
        </ol>
      ) : null}
      <SecurityHeading key={step}>{stepTitles[step]}</SecurityHeading>
      <SecurityNotice feedback={feedback} />
      {step === "off" || step === "on" ? (
        <>
          <div className="w-fit">
            <StatusBadge tone={step === "on" ? "success" : "neutral"}>
              {step === "on" ? "On" : "Off"}
            </StatusBadge>
          </div>
          <p className="text-sm text-field-hint">
            {step === "on"
              ? "Your authenticator app provides a code when you sign in."
              : "Use a code from an authenticator app as a second check when you sign in."}
          </p>
          <div className={securityActions}>
            {step === "off" ? (
              <Button disabled={busy} onClick={actions.onStart}>
                Turn on
              </Button>
            ) : (
              <>
                <Button
                  variant="outline"
                  className={securityOutline}
                  disabled={busy}
                  onClick={actions.onRequestNewCodes}
                >
                  New backup codes
                </Button>
                <Button
                  variant="outline"
                  className="border border-danger text-danger"
                  disabled={busy}
                  onClick={actions.onRequestDisable}
                >
                  Turn off
                </Button>
              </>
            )}
          </div>
        </>
      ) : null}
      {view.step === "setup" ? (
        <>
          <p className="text-sm text-field-hint">
            Scan the QR code in your authenticator app, or enter the setup key manually.
          </p>
          {view.qrCode ? (
            <div className="mx-auto grid size-40 max-w-full place-items-center rounded-xl border border-border bg-white p-3 [&_img]:size-full [&_svg]:size-full">
              {view.qrCode}
            </div>
          ) : null}
          <div className="grid min-w-0 gap-2 rounded-xl border border-border bg-canvas p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0">
              <p className="text-xs font-medium text-field-hint">Setup key</p>
              <code className="text-sm [overflow-wrap:anywhere]">{view.setupKey}</code>
            </div>
            <Button
              variant="outline"
              size="sm"
              className={securityOutline}
              disabled={busy || !view.setupKey}
              onClick={() => actions.onCopy(view.setupKey)}
            >
              Copy key
            </Button>
          </div>
          <Button disabled={busy || !view.setupKey} onClick={actions.onContinueSetup}>
            Continue
          </Button>
        </>
      ) : null}
      {step === "code" ? (
        <>
          <p className="text-sm text-field-hint">
            Open your authenticator app and enter the current code for PaySplit.
          </p>
          <SecurityCodeForm method="totp" busy={busy} onSubmit={actions.onVerifyCode} label="Verify code" />
        </>
      ) : null}
      {view.step === "backup" ? (
        <BackupCodes
          key={view.source}
          codes={view.codes}
          busy={busy}
          onCopy={actions.onCopy}
          onDownload={actions.onDownloadCodes}
          onDone={actions.onDone}
        />
      ) : null}
      {step === "confirm-refresh" || step === "confirm-disable" ? (
        <>
          <p className="text-sm text-field-hint">
            {step === "confirm-refresh"
              ? "Your existing backup codes will stop working as soon as you generate new ones."
              : "You’ll be able to sign in without a code from your authenticator app."}
          </p>
          <div className={securityActions}>
            <Button variant="outline" className={securityOutline} disabled={busy} onClick={actions.onBack}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={step === "confirm-refresh" ? actions.onConfirmNewCodes : actions.onConfirmDisable}
            >
              {step === "confirm-refresh" ? "Generate new codes" : "Turn off"}
            </Button>
          </div>
        </>
      ) : null}
      {step === "setup" || step === "code" ? (
        <Button
          variant="outline"
          size="sm"
          className={securityOutline}
          disabled={busy}
          onClick={actions.onBack}
        >
          {step === "setup" ? "Cancel setup" : "Back to setup key"}
        </Button>
      ) : null}
    </div>
  );
}
