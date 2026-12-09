"use client";

import { Button, Modal } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import LandingScreen from "./landing";
import {
  ActionLink,
  type Field,
  type FormContract,
  focus,
  ScreenContent,
  ScreenForm,
  type ScreenState,
} from "./shared";
import { ThemeToggle } from "./theme-toggle";

export type AuthFlow =
  | "sign-in"
  | "sign-up"
  | "verify-email"
  | "forgot-password"
  | "reset-password"
  | "welcome";

const email: Field = {
  name: "email",
  fullWidth: true,
  label: "Email",
  type: "email",
  placeholder: "Enter your email",
  autoComplete: "email",
};
const password: Field = {
  name: "password",
  fullWidth: true,
  label: "Password",
  type: "password",
  placeholder: "Enter your password",
  autoComplete: "current-password",
};
const newPassword: Field = {
  ...password,
  label: "New password",
  autoComplete: "new-password",
  hint: "Use at least eight characters.",
};
const screens: Record<
  AuthFlow,
  { title: string; description: string; fields: readonly Field[]; label: string }
> = {
  "sign-in": {
    title: "Welcome back!",
    description: "Please enter your details, to log in to your account",
    fields: [email, password, { name: "remember", label: "Remember for 30 days", type: "checkbox" }],
    label: "Confirm",
  },
  "sign-up": {
    title: "Create an account",
    description: "Enter your email to create account",
    fields: [
      email,
      { name: "firstName", label: "First Name", placeholder: "Enter first name", autoComplete: "given-name" },
      { name: "lastName", label: "Last Name", placeholder: "Enter last name", autoComplete: "family-name" },
    ],
    label: "Confirm",
  },
  "verify-email": {
    title: "Please check your email",
    description: "Enter the verification code sent to your email.",
    fields: [
      {
        name: "code",
        label: "Verification code",
        autoComplete: "one-time-code",
        placeholder: "000000",
        pattern: "[0-9]{6}",
        maxLength: 6,
      },
    ],
    label: "Verify email",
  },
  "forgot-password": {
    title: "Forgot password?",
    description: "Enter the email address associated with your account.",
    fields: [email],
    label: "Send reset instructions",
  },
  "reset-password": {
    title: "Reset password",
    description: "Choose a new password for your PaySplit account.",
    fields: [
      newPassword,
      {
        ...newPassword,
        name: "confirmPassword",
        label: "Confirm new password",
        hint: "Enter your new password again.",
      },
    ],
    label: "Reset password",
  },
  welcome: {
    title: "Welcome to PaySplit",
    description:
      "Your account and security credentials are confirmed. Personalise your profile and set up your salary partitions.",
    fields: [],
    label: "Continue to KYC",
  },
};

type AuthScreenProps = FormContract &
  ScreenState & { flow: AuthFlow; email?: string; name?: string; onClose: () => void; onResend: () => void };
export function AuthScreen({
  flow,
  email: address,
  name,
  onClose,
  onResend,
  onSubmit,
  errors,
  submitting,
  ...state
}: AuthScreenProps) {
  const screen = screens[flow];
  const isEntryForm = flow === "sign-in" || flow === "sign-up";
  return (
    <div className="contents" data-paysplit-fixed-theme={isEntryForm || undefined}>
      <LandingScreen />
      <Modal
        open
        onClose={onClose}
        title={flow === "welcome" && name ? `${screen.title}, ${name}` : screen.title}
        description={
          flow === "verify-email" && address ? `We've sent a code to ${address}` : screen.description
        }
        icon={<Image src="/screens/mark.svg" alt="" width={48} height={48} unoptimized />}
        width={flow === "welcome" ? 803 : 540}
      >
        {isEntryForm ? null : <ThemeToggle className="absolute top-4 left-4" />}
        <ScreenContent
          {...state}
          status={isEntryForm && state.status === "loading" ? "default" : (state.status ?? "default")}
        >
          {flow === "welcome" ? (
            <div className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-sm border border-border p-5">
                  <p className="text-sm text-primary-700">Step 1</p>
                  <strong className="block">Profile &amp; Identity Verification</strong>
                  <p className="text-sm text-gray-700">Biometric liveness</p>
                </div>
                <div className="rounded-sm border border-border p-5">
                  <p className="text-sm text-primary-700">Step 2</p>
                  <strong className="block">Setup Checklist</strong>
                  <p className="text-sm text-gray-700">Income, wallets and rules</p>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <ActionLink outline href="/dashboard">
                  Go to Dashboard
                </ActionLink>
                <ActionLink href="/kyc">Continue to KYC</ActionLink>
              </div>
            </div>
          ) : (
            <>
              <ScreenForm
                fields={screen.fields}
                twoColumns={flow === "sign-in" || flow === "sign-up"}
                onSubmit={onSubmit}
                submitting={submitting}
                {...(errors ? { errors } : {})}
                label={screen.label}
              >
                {flow === "sign-in" ? (
                  <Link
                    href="/forgot-password"
                    className={`inline-flex min-h-11 items-center justify-end text-sm font-medium text-primary-700 ${focus}`}
                  >
                    Forgot password
                  </Link>
                ) : null}
              </ScreenForm>
              {flow === "sign-up" ? (
                <nav className="mt-3 flex flex-wrap justify-center gap-x-4" aria-label="PaySplit policies">
                  <Link
                    href="/terms"
                    className={`inline-flex min-h-11 items-center text-sm text-primary-700 ${focus}`}
                  >
                    Terms and Conditions
                  </Link>
                  <Link
                    href="/privacy"
                    className={`inline-flex min-h-11 items-center text-sm text-primary-700 ${focus}`}
                  >
                    Privacy Policy
                  </Link>
                </nav>
              ) : null}
              {flow === "verify-email" ? (
                <div className="text-center">
                  <Button variant="text" className="min-h-11" onClick={onResend}>
                    Didn’t get a code? Click to resend.
                  </Button>
                </div>
              ) : null}
              {flow === "sign-in" || flow === "sign-up" ? (
                <p className="mt-5 border-t border-border pt-3 text-center text-sm text-gray-700">
                  {flow === "sign-in" ? "Don’t have an account?" : "Already have an account?"}{" "}
                  <Link
                    className={`inline-flex min-h-11 items-center font-medium text-primary-700 ${focus}`}
                    href={flow === "sign-in" ? "/sign-up" : "/sign-in"}
                  >
                    {flow === "sign-in" ? "Create One" : "Sign in"}
                  </Link>
                </p>
              ) : null}
            </>
          )}
        </ScreenContent>
      </Modal>
    </div>
  );
}

const next: Record<AuthFlow, string> = {
  "sign-in": "/dashboard",
  "sign-up": "/verify-email",
  "verify-email": "/verify-email?welcome=1",
  "forgot-password": "/reset-password",
  "reset-password": "/sign-in",
  welcome: "/kyc",
};
export function AuthPreview({ flow, status }: { flow: AuthFlow; status?: ScreenState["status"] }) {
  const router = useRouter();
  const [current, setCurrent] = useState(status ?? "default");
  return (
    <AuthScreen
      flow={flow}
      name="Paul"
      email="paul.clarke@example.com"
      onClose={() => router.push("/")}
      onSubmit={() => router.push(next[flow])}
      submitting={false}
      status={current}
      onRetry={() => setCurrent("default")}
      onResend={() => setCurrent("success")}
      {...(current === "success" ? { message: "Verification code resent." } : {})}
    />
  );
}
