"use client";

import { useAuth, useSignIn, useSignUp, useUser } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthScreen, type AuthFlow as Flow } from "@/screens/auth";
import type { FormValues, ScreenState } from "@/screens/shared";

// Clerk reports bad fields by their API names; the screens use the form field names.
const fieldNames: Record<string, string> = {
  identifier: "email",
  email_address: "email",
  password: "password",
  first_name: "firstName",
  last_name: "lastName",
  code: "code",
  current_password: "currentPassword",
  new_password: "newPassword",
};

type Outcome = { errors?: Record<string, string>; message?: string };

export function describe(error: unknown): Outcome {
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

const text = (values: FormValues, name: string) => String(values[name] ?? "").trim();

/** Runs one auth screen against Clerk. The screen itself stays presentational. */
export function AuthFlow({ flow }: { flow: Flow }) {
  const router = useRouter();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { user } = useUser();
  const { isSignedIn, getToken } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome & { notice?: string }>({});

  // The server can miss a session whose short-lived token ran out while the tab was idle, and send a signed-in member
  // here. A fresh token and a full page load put them back in.
  useEffect(() => {
    if (!isSignedIn || (flow !== "sign-in" && flow !== "sign-up")) return;
    void getToken({ skipCache: true })
      .then((token) => token && window.location.replace("/dashboard"))
      .catch(() => undefined);
  }, [isSignedIn, flow, getToken]);

  // Each step returns a Clerk error (or null). Field errors go next to the field; anything else shows above the form.
  async function run(step: () => Promise<{ error: unknown } | undefined>) {
    setSubmitting(true);
    setOutcome({});
    try {
      const result = await step();
      if (result?.error) setOutcome(describe(result.error));
    } catch (error) {
      setOutcome(describe(error));
    } finally {
      setSubmitting(false);
    }
  }

  const go = (path: string) => () => router.push(path);

  async function finishSignIn() {
    if (signIn.status === "complete") return signIn.finalize({ navigate: go("/dashboard") });
    // A new device or a second factor: Clerk emails a code, which the verify screen collects.
    if (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") {
      const sent = await signIn.mfa.sendEmailCode();
      if (!sent.error) router.push("/verify-email?step=sign-in");
      return sent;
    }
    return { error: null };
  }

  const submit: Record<Flow, (values: FormValues) => Promise<{ error: unknown } | undefined>> = {
    "sign-in": async (values) => {
      const attempt = await signIn.password({
        identifier: text(values, "email"),
        password: text(values, "password"),
      });
      if (attempt.error) return attempt;
      return finishSignIn();
    },
    "sign-up": async (values) => {
      const created = await signUp.password({
        emailAddress: text(values, "email"),
        password: text(values, "password"),
        firstName: text(values, "firstName"),
        lastName: text(values, "lastName"),
      });
      if (created.error) return created;
      const sent = await signUp.verifications.sendEmailCode();
      if (!sent.error) router.push("/verify-email");
      return sent;
    },
    "verify-email": async (values) => {
      const code = text(values, "code");
      if (new URLSearchParams(window.location.search).get("step") === "sign-in") {
        const verified = await signIn.mfa.verifyEmailCode({ code });
        if (verified.error) return verified;
        return finishSignIn();
      }
      const verified = await signUp.verifications.verifyEmailCode({ code });
      if (verified.error) return verified;
      if (signUp.status !== "complete") return { error: null };
      return signUp.finalize({ navigate: go("/verify-email?welcome=1") });
    },
    "forgot-password": async (values) => {
      const created = await signIn.create({ identifier: text(values, "email") });
      if (created.error) return created;
      const sent = await signIn.resetPasswordEmailCode.sendCode();
      if (!sent.error) router.push("/reset-password");
      return sent;
    },
    "reset-password": async (values) => {
      if (text(values, "password") !== text(values, "confirmPassword")) {
        setOutcome({ errors: { confirmPassword: "The passwords don't match." } });
        return undefined;
      }
      const verified = await signIn.resetPasswordEmailCode.verifyCode({ code: text(values, "code") });
      if (verified.error) return verified;
      const saved = await signIn.resetPasswordEmailCode.submitPassword({
        password: text(values, "password"),
      });
      if (saved.error) return saved;
      return finishSignIn();
    },
    welcome: async () => {
      router.push("/kyc");
      return undefined;
    },
  };

  async function resend() {
    const signingIn = new URLSearchParams(window.location.search).get("step") === "sign-in";
    await run(async () => {
      const sent = signingIn ? await signIn.mfa.sendEmailCode() : await signUp.verifications.sendEmailCode();
      if (!sent.error) setOutcome({ notice: "We sent you a new code." });
      return sent;
    });
  }

  const status: ScreenState["status"] = outcome.notice ? "success" : outcome.message ? "error" : "default";
  const email = signUp.emailAddress ?? signIn.identifier ?? undefined;
  return (
    <>
      {/* Clerk's bot protection renders its (usually invisible) check here during sign-up. */}
      {flow === "sign-up" ? <div id="clerk-captcha" /> : null}
      <AuthScreen
        flow={flow}
        {...(user?.firstName ? { name: user.firstName } : {})}
        {...(email ? { email } : {})}
        onClose={go("/")}
        onSubmit={(values) => run(() => submit[flow](values))}
        onResend={resend}
        submitting={submitting}
        status={status}
        onRetry={() => setOutcome({})}
        {...(outcome.errors ? { errors: outcome.errors } : {})}
        {...(outcome.message || outcome.notice ? { message: outcome.notice ?? outcome.message } : {})}
      />
    </>
  );
}
