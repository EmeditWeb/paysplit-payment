"use client";

import { useAuth, useClerk, useSignIn } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { call } from "@/live/api";
import { AdminLogin } from "@/screens/admin";

const fieldNames: Record<string, string> = {
  identifier: "email",
  email_address: "email",
  password: "password",
  code: "code",
};
type Outcome = { errors?: Record<string, string>; message?: string };
type Values = Record<string, FormDataEntryValue | boolean>;
type Step = { error: unknown } | undefined;

function describe(error: unknown): Outcome {
  if (!isClerkAPIResponseError(error)) return { message: "Something went wrong. Please try again." };
  const errors: Record<string, string> = {};
  let message: string | undefined;
  for (const e of error.errors) {
    const param = typeof e.meta?.paramName === "string" ? fieldNames[e.meta.paramName] : undefined;
    const text = e.longMessage ?? e.message;
    if (param) errors[param] ??= text;
    else message ??= text;
  }
  return Object.keys(errors).length
    ? { errors, ...(message ? { message } : {}) }
    : { message: message ?? error.message };
}
const text = (values: Values, name: string) => String(values[name] ?? "").trim();

/**
 * Admin sign-in and password reset against Clerk, then our own two-factor code for staff who turned it on. Access itself
 * is checked by the console layout.
 */
export function AdminSignIn({
  recovery = false,
  denied = false,
  twoFactor = false,
}: {
  recovery?: boolean;
  denied?: boolean;
  /** Signed in with Clerk, but this sign-in still owes a code. */
  twoFactor?: boolean;
}) {
  const router = useRouter();
  const { signIn } = useSignIn();
  const { isSignedIn, getToken } = useAuth();
  const { signOut } = useClerk();
  const [step, setStep] = useState<"code" | "reset">();
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(
    denied ? { message: "This account doesn't have admin access." } : {},
  );

  // A signed-in member without a staff role lands here; end that session so another account can sign in.
  useEffect(() => {
    if (denied && isSignedIn) void signOut();
  }, [denied, isSignedIn, signOut]);

  // The server can miss a session whose short-lived token ran out while the tab was idle, and send signed-in staff
  // here. A fresh token and a full page load put them back in.
  useEffect(() => {
    if (!isSignedIn || denied || twoFactor) return;
    void getToken({ skipCache: true })
      .then((token) => token && window.location.replace("/"))
      .catch(() => undefined);
  }, [denied, twoFactor, isSignedIn, getToken]);

  async function finish(): Promise<Step> {
    if (signIn.status === "complete") return signIn.finalize({ navigate: () => router.push("/") });
    if (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") {
      const sent = await signIn.mfa.sendEmailCode();
      if (!sent.error) setStep("code");
      return sent;
    }
    return { error: null };
  }

  async function submit(values: Values): Promise<Step> {
    if (twoFactor) {
      const code = text(values, "code");
      const method = /^\d{6}$/.test(code) ? "totp" : "backup_code";
      try {
        await call(await getToken(), "/v1/two-factor/verify", { method, code });
        window.location.assign("/");
      } catch (error) {
        setOutcome({ errors: { code: error instanceof Error ? error.message : "Please try again." } });
      }
      return undefined;
    }
    if (step === "code") {
      const verified = await signIn.mfa.verifyEmailCode({ code: text(values, "code") });
      return verified.error ? verified : finish();
    }
    if (step === "reset") {
      const verified = await signIn.resetPasswordEmailCode.verifyCode({ code: text(values, "code") });
      if (verified.error) return verified;
      const saved = await signIn.resetPasswordEmailCode.submitPassword({
        password: text(values, "password"),
      });
      return saved.error ? saved : finish();
    }
    if (recovery) {
      const created = await signIn.create({ identifier: text(values, "email") });
      if (created.error) return created;
      const sent = await signIn.resetPasswordEmailCode.sendCode();
      if (!sent.error) setStep("reset");
      return sent;
    }
    const attempt = await signIn.password({
      identifier: text(values, "email"),
      password: text(values, "password"),
    });
    return attempt.error ? attempt : finish();
  }

  return (
    <AdminLogin
      recovery={recovery}
      {...(twoFactor ? { step: "two-factor" as const } : step ? { step } : {})}
      onSignOut={() => void signOut({ redirectUrl: "/sign-in" })}
      {...(outcome.message ? { message: outcome.message } : {})}
      {...(outcome.errors ? { errors: outcome.errors } : {})}
      submitting={submitting}
      onSubmit={async (values) => {
        setSubmitting(true);
        setOutcome({});
        try {
          const result = await submit(values);
          if (result?.error) setOutcome(describe(result.error));
        } catch (error) {
          setOutcome(describe(error));
        } finally {
          setSubmitting(false);
        }
      }}
    />
  );
}
