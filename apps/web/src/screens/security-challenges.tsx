"use client";

import { Button, Modal } from "@paysplit/ui";
import { useState } from "react";
import {
  SecurityCodeForm,
  type SecurityFeedback,
  SecurityHeading,
  SecurityNotice,
  securityActions,
  securityOutline,
  securityTerminal,
} from "./security-ui";

export type SignInMethod = "totp" | "backup_code";
export type ConfirmMethod = "password" | "email_code" | SignInMethod | "biometrics";
export type ConfirmCredential =
  | { method: Exclude<ConfirmMethod, "biometrics">; value: string }
  | { method: "biometrics" };

const methods = {
  password: { label: "Password", description: "Enter your password to continue." },
  email_code: { label: "Email code", description: "Enter the 6-digit code sent to your email." },
  totp: { label: "Authenticator code", description: "Enter the 6-digit code from your authenticator app." },
  backup_code: { label: "Backup code", description: "Enter one of the backup codes you saved." },
  biometrics: {
    label: "Fingerprint or face",
    description: "Use your fingerprint, face or device PIN to confirm it’s you.",
  },
};

export type BiometricSignInActionProps = {
  support: "supported" | "unsupported" | "checking" | "unavailable";
  feedback?: SecurityFeedback;
  onSignIn: () => void;
  onCancel?: () => void;
};

export function BiometricSignInAction({ support, feedback, onSignIn, onCancel }: BiometricSignInActionProps) {
  const [asked, setAsked] = useState(false);
  const busy = feedback?.status === "loading";
  // Not connected yet: the button can be pressed, and says so.
  const comingSoon = support === "unavailable";
  return (
    <div className="mt-4 grid min-w-0 gap-2">
      <Button
        variant="outline"
        className={securityOutline}
        disabled={(support !== "supported" && !comingSoon) || busy || feedback?.status === "success"}
        onClick={comingSoon ? () => setAsked(true) : onSignIn}
      >
        Sign in with fingerprint or face
      </Button>
      {comingSoon ? (
        <p role="status" className="text-center text-xs text-field-hint">
          {asked ? "Coming soon. Use your password for now." : null}
        </p>
      ) : support !== "supported" ? (
        <p
          className="text-center text-xs text-field-hint"
          role={support === "checking" ? "status" : undefined}
        >
          {support === "checking"
            ? "Checking device support…"
            : "Fingerprint or face sign-in is unavailable. You can still use your password."}
        </p>
      ) : null}
      <SecurityNotice feedback={feedback} />
      {busy && onCancel ? (
        <Button variant="outline" className={securityOutline} size="sm" onClick={onCancel}>
          Cancel
        </Button>
      ) : null}
    </div>
  );
}

export type SignInChallengeScreenProps = {
  open: boolean;
  method: SignInMethod;
  feedback?: SecurityFeedback;
  onVerify: (method: SignInMethod, code: string) => void;
  onMethodChange: (method: SignInMethod) => void;
  onBack: () => void;
  onDone: () => void;
};

export function SignInChallengeScreen({
  open,
  method,
  feedback,
  onVerify,
  onMethodChange,
  onBack,
  onDone,
}: SignInChallengeScreenProps) {
  const busy = feedback?.status === "loading";
  const terminal = securityTerminal(feedback);
  return (
    <Modal
      open={open}
      onClose={onBack}
      mobilePage
      mobileToolbar
      width={440}
      title="Two-factor authentication"
    >
      {open ? (
        <div className="grid min-w-0 gap-4">
          <SecurityNotice feedback={feedback} />
          {terminal ? (
            <Button onClick={feedback?.status === "success" ? onDone : onBack}>
              {feedback?.status === "success" ? "Done" : "Back to sign in"}
            </Button>
          ) : (
            <>
              <SecurityHeading key={method}>{methods[method].label}</SecurityHeading>
              <p className="text-sm text-field-hint">{methods[method].description}</p>
              <SecurityCodeForm
                key={method}
                method={method}
                busy={busy}
                onSubmit={(code) => onVerify(method, code)}
              />
              <Button
                variant="outline"
                className={securityOutline}
                disabled={busy}
                onClick={() => onMethodChange(method === "totp" ? "backup_code" : "totp")}
              >
                {method === "totp" ? "Use a backup code instead" : "Use an authenticator code instead"}
              </Button>
              <Button variant="text" className="min-h-12 text-primary-700" onClick={onBack}>
                Back to sign in
              </Button>
            </>
          )}
        </div>
      ) : null}
    </Modal>
  );
}

export type ConfirmIdentityWindowProps = {
  open: boolean;
  method: ConfirmMethod | null;
  availableMethods?: readonly ConfirmMethod[];
  feedback?: SecurityFeedback;
  onVerify: (credential: ConfirmCredential) => void;
  onChangeMethod?: (method: ConfirmMethod) => void;
  onRetry?: () => void;
  onCancel: () => void;
  onDone: () => void;
};

export function ConfirmIdentityWindow({
  open,
  method,
  availableMethods = [],
  feedback,
  onVerify,
  onChangeMethod,
  onRetry,
  onCancel,
  onDone,
}: ConfirmIdentityWindowProps) {
  const busy = feedback?.status === "loading";
  const terminal = securityTerminal(feedback);
  const alternatives = onChangeMethod ? availableMethods.filter((item) => item !== method) : [];
  return (
    <Modal open={open} onClose={onCancel} title="Confirm it’s you" width={440}>
      {open ? (
        <div className="grid min-w-0 gap-4">
          <SecurityNotice feedback={feedback} />
          {terminal ? (
            <Button onClick={feedback?.status === "success" ? onDone : onCancel}>
              {feedback?.status === "success" ? "Done" : "Close"}
            </Button>
          ) : (
            <>
              {method ? (
                <>
                  <SecurityHeading key={method}>{methods[method].label}</SecurityHeading>
                  <p className="text-sm text-field-hint">{methods[method].description}</p>
                </>
              ) : null}
              {method === "biometrics" ? (
                <Button disabled={busy} onClick={() => onVerify({ method })}>
                  Use fingerprint or face
                </Button>
              ) : method ? (
                <SecurityCodeForm
                  key={method}
                  method={method}
                  busy={busy}
                  onSubmit={(value) => onVerify({ method, value })}
                />
              ) : !busy && !alternatives.length ? (
                <p className="text-sm text-field-hint">No verification method is available here.</p>
              ) : null}
              {onRetry && !method && feedback?.status === "error" ? (
                <Button onClick={onRetry}>Try again</Button>
              ) : null}
              {onChangeMethod && alternatives.length ? (
                <fieldset className="grid gap-2 rounded-xl border border-border p-3" disabled={busy}>
                  <legend className="px-1 text-sm font-medium">
                    {method ? "Try another method" : "Choose a verification method"}
                  </legend>
                  {alternatives.map((item) => (
                    <Button
                      key={item}
                      size="sm"
                      variant="outline"
                      className={securityOutline}
                      onClick={() => onChangeMethod(item)}
                    >
                      {methods[item].label}
                    </Button>
                  ))}
                </fieldset>
              ) : null}
              <div className={securityActions}>
                <Button variant="outline" className={securityOutline} onClick={onCancel}>
                  Cancel
                </Button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
