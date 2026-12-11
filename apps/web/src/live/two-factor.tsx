"use client";

import { useAuth, useClerk } from "@clerk/nextjs";
import type { BackupCodes, TwoFactorCode, TwoFactorSetup } from "@paysplit/contracts";
import { type ReactNode, useState } from "react";
import { encode } from "uqr";
import LandingScreen from "@/screens/landing";
import {
  ConfirmIdentityWindow,
  SignInChallengeScreen,
  type SignInMethod,
} from "@/screens/security-challenges";
import type { SecurityFeedback } from "@/screens/security-ui";
import type { TwoFactorScreenProps, TwoFactorView } from "@/screens/two-factor-screen";
import { call, json, saveFile } from "./api";

const api = {
  setup: (token: string | null) => call<TwoFactorSetup>(token, "/v1/two-factor/setup", { method: "POST" }),
  confirm: (token: string | null, code: string) =>
    call<BackupCodes>(token, "/v1/two-factor/confirm", json("POST", { code })),
  verify: (token: string | null, input: TwoFactorCode) =>
    call<null>(token, "/v1/two-factor/verify", json("POST", input)),
  newCodes: (token: string | null, input: TwoFactorCode) =>
    call<BackupCodes>(token, "/v1/two-factor/backup-codes", json("POST", input)),
  turnOff: (token: string | null, input: TwoFactorCode) =>
    call<null>(token, "/v1/two-factor/turn-off", json("POST", input)),
};

const methods: readonly SignInMethod[] = ["totp", "backup_code"];
const problem = (error: unknown): SecurityFeedback => ({
  status: "error",
  message: error instanceof Error ? error.message : "Something went wrong. Please try again.",
});

/** Drawn here in the browser, so the key inside it is never sent anywhere to make a picture. */
function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { ecc: "L", border: 0 });
  const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="QR code for your authenticator app"
      shapeRendering="crispEdges"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}

/**
 * The two-factor section of Settings. `guard` asks for the password before a new key is made. Turning it off or making
 * new backup codes asks for a code, in the second window this returns.
 */
export function useTwoFactor(
  enabled: boolean,
  guard: <T>(action: () => Promise<T>) => Promise<T>,
): [screen: TwoFactorScreenProps, dialog: ReactNode] {
  const { getToken } = useAuth();
  const [view, setView] = useState<TwoFactorView>({ step: enabled ? "on" : "off" });
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [feedback, setFeedback] = useState<SecurityFeedback>();
  const [asking, setAsking] = useState<"new-codes" | "turn-off" | null>(null);
  const [method, setMethod] = useState<SignInMethod>("totp");
  const [answer, setAnswer] = useState<SecurityFeedback>();

  const move = (next: TwoFactorView, message?: string) => {
    setView(next);
    setFeedback(message ? { status: "success", message } : undefined);
  };
  const setupView = ({ setupKey, uri }: TwoFactorSetup): TwoFactorView => ({
    step: "setup",
    setupKey,
    qrCode: <QrCode text={uri} />,
  });

  async function start() {
    setFeedback({ status: "loading" });
    try {
      // A fresh token, so the API sees a password that was given a moment ago.
      const made = await guard(async () => api.setup(await getToken({ skipCache: true })));
      setSetup(made);
      move(setupView(made));
    } catch (error) {
      setFeedback(problem(error));
    }
  }

  async function confirm(code: string) {
    setFeedback({ status: "loading" });
    try {
      const { codes } = await api.confirm(await getToken(), code);
      setSetup(null);
      move({ step: "backup", codes, source: "setup" });
    } catch (error) {
      setFeedback(problem(error));
    }
  }

  function ask(action: NonNullable<typeof asking>) {
    setMethod("totp");
    setAnswer(undefined);
    setAsking(action);
  }

  async function answered(input: TwoFactorCode) {
    setAnswer({ status: "loading" });
    try {
      const token = await getToken();
      if (asking === "new-codes") {
        const { codes } = await api.newCodes(token, input);
        move({ step: "backup", codes, source: "refresh" });
      } else {
        await api.turnOff(token, input);
        move({ step: "off" }, "Two-factor authentication is off.");
      }
      setAsking(null);
    } catch (error) {
      setAnswer(problem(error));
    }
  }

  return [
    {
      view,
      ...(feedback ? { feedback } : {}),
      onStart: () => void start(),
      onContinueSetup: () => move({ step: "code" }),
      onVerifyCode: (code) => void confirm(code),
      onCopy: (value) =>
        void navigator.clipboard.writeText(value).then(
          () => setFeedback({ status: "success", message: "Copied." }),
          () => setFeedback({ status: "error", message: "Couldn't copy. Select the text to copy it." }),
        ),
      onDownloadCodes: (codes) =>
        saveFile(
          new Blob([`PaySplit backup codes. Each one works once.\n\n${codes.join("\n")}\n`], {
            type: "text/plain",
          }),
          "paysplit-backup-codes.txt",
        ),
      onDone: () => move({ step: "on" }, "Two-factor authentication is on."),
      onRequestNewCodes: () => move({ step: "confirm-refresh" }),
      onConfirmNewCodes: () => ask("new-codes"),
      onRequestDisable: () => move({ step: "confirm-disable" }),
      onConfirmDisable: () => ask("turn-off"),
      onBack: () => {
        if (view.step === "code" && setup) return move(setupView(setup));
        setSetup(null);
        move({ step: view.step === "setup" ? "off" : "on" });
      },
    },
    <ConfirmIdentityWindow
      key="two-factor-code"
      open={asking !== null}
      method={method}
      availableMethods={methods}
      {...(answer ? { feedback: answer } : {})}
      onVerify={(given) => {
        if (given.method === "totp" || given.method === "backup_code")
          void answered({ method: given.method, code: given.value });
      }}
      onChangeMethod={(next) => {
        setAnswer(undefined);
        setMethod(next === "backup_code" ? "backup_code" : "totp");
      }}
      onCancel={() => setAsking(null)}
      onDone={() => setAsking(null)}
    />,
  ];
}

/** The code a new sign-in has to give. The API refuses everything else until it does. */
export function TwoFactorSignIn() {
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const [method, setMethod] = useState<SignInMethod>("totp");
  const [feedback, setFeedback] = useState<SecurityFeedback>();

  async function verify(input: TwoFactorCode) {
    setFeedback({ status: "loading" });
    try {
      await api.verify(await getToken(), input);
      // A full load, so nothing from before the code was given is shown.
      window.location.assign("/dashboard");
    } catch (error) {
      setFeedback(problem(error));
    }
  }

  return (
    <>
      <div className="hidden md:contents">
        <LandingScreen />
      </div>
      <SignInChallengeScreen
        open
        method={method}
        {...(feedback ? { feedback } : {})}
        onVerify={(used, code) => void verify({ method: used, code })}
        onMethodChange={(next) => {
          setFeedback(undefined);
          setMethod(next);
        }}
        onBack={() => void signOut({ redirectUrl: "/sign-in" })}
        onDone={() => undefined}
      />
    </>
  );
}
