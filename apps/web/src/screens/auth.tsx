"use client";

import { Button, Modal } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { useCompletionSound } from "./completion-sound";
import LandingScreen from "./landing";
import { MobileSetupSteps } from "./mobile-setup-flow";
import {
  BiometricSignInAction,
  type BiometricSignInActionProps,
  SignInChallengeScreen,
  type SignInChallengeScreenProps,
} from "./security-challenges";
import {
  ActionLink,
  type Field,
  type FormContract,
  focus,
  ScreenContent,
  ScreenForm,
  type ScreenState,
} from "./shared";
import { VerificationCodeField } from "./verification-code-field";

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
const verificationCode: Field = {
  name: "code",
  label: "Verification code",
  autoComplete: "one-time-code",
  placeholder: "000000",
  pattern: "[0-9]{6}",
  maxLength: 6,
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
    description: "Enter your details, to log in to your account",
    fields: [email, password, { name: "remember", label: "Remember for 30 days", type: "checkbox" }],
    label: "Confirm",
  },
  "sign-up": {
    title: "Create an account",
    description: "Enter your details, to create your account",
    fields: [
      { name: "firstName", label: "First Name", placeholder: "Enter first name", autoComplete: "given-name" },
      { name: "lastName", label: "Last Name", placeholder: "Enter last name", autoComplete: "family-name" },
      { ...email, label: "Email Address" },
      { ...newPassword, label: "Password", placeholder: "Create a password" },
    ],
    label: "Confirm",
  },
  "verify-email": {
    title: "Please check your email",
    description: "Enter the verification code sent to your email.",
    fields: [verificationCode],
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
    description: "Enter the code we emailed you and choose a new password.",
    fields: [
      verificationCode,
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
      "Your account has been created successfully. Personalise your profile and set up your salary partitions.",
    fields: [],
    label: "Continue to KYC",
  },
};

const mobileLabels: Partial<Record<AuthFlow, string>> = {
  "sign-in": "Login",
  "sign-up": "Sign Up",
  "forgot-password": "Continue",
  "reset-password": "Continue",
};

export type AuthScreenProps = FormContract &
  ScreenState & {
    flow: AuthFlow;
    email?: string;
    name?: string;
    onClose: () => void;
    onResend: () => void;
    biometricSignIn?: BiometricSignInActionProps;
    signInChallenge?: Omit<SignInChallengeScreenProps, "open">;
  };
export function AuthScreen({
  flow,
  email: address,
  name,
  onClose,
  onResend,
  onSubmit,
  errors,
  submitting,
  biometricSignIn,
  signInChallenge,
  ...state
}: AuthScreenProps) {
  const screen = screens[flow];
  useCompletionSound(flow === "welcome" && state.status !== "error" && state.status !== "loading");
  if (flow === "sign-in" && signInChallenge) {
    return <SignInChallengeScreen open {...signInChallenge} />;
  }
  const isEntryForm = flow === "sign-in" || flow === "sign-up";
  return (
    <div
      className="paysplit-auth contents"
      data-auth-flow={flow}
      data-paysplit-fixed-theme={isEntryForm || undefined}
    >
      <div className="hidden md:contents">
        <LandingScreen />
      </div>
      <Modal
        open
        className={
          flow === "welcome"
            ? "paysplit-confirmed-dialog"
            : `paysplit-desktop-auth-dialog${isEntryForm ? " max-md:[&_.paysplit-dialog-heading>button]:hidden max-md:[&_.paysplit-dialog-heading>div:first-child]:left-4" : ""}`
        }
        mobilePage
        mobileIcon={flow === "welcome"}
        {...(flow === "verify-email" ? { mobileTitle: "Check Your Email" } : {})}
        {...(flow === "sign-up" ? { mobileTitle: "Create Account" } : {})}
        {...(flow === "forgot-password" ? { mobileTitle: "Forgot Password" } : {})}
        mobileAction={
          isEntryForm ? (
            <p className="text-right text-charcoal">
              {flow === "sign-up" ? "Already have an account?" : "Don’t have an account?"}{" "}
              <Link
                className={`inline-flex min-h-12 items-center font-medium text-primary-700 ${focus}`}
                href={flow === "sign-up" ? "/sign-in" : "/sign-up"}
              >
                {flow === "sign-up" ? "Log in" : "Sign up"}
              </Link>
            </p>
          ) : null
        }
        onClose={onClose}
        title={flow === "welcome" && name ? `${screen.title}, ${name}` : screen.title}
        description={
          flow === "verify-email" && address
            ? `We have sent a 6-digit code to ${address}.`
            : screen.description
        }
        icon={
          <>
            <Image
              src="/screens/mark.svg"
              alt=""
              width={48}
              height={48}
              className={flow === "welcome" ? "hidden" : ""}
              unoptimized
            />
            {flow === "welcome" ? (
              <Image
                src="/app-design/onboarding-badge.svg"
                alt=""
                width={118}
                height={118}
                loading="eager"
                className="md:relative md:z-10 md:size-36"
                unoptimized
              />
            ) : null}
          </>
        }
        width={flow === "welcome" ? 803 : 540}
      >
        <ScreenContent
          {...state}
          status={isEntryForm && state.status === "loading" ? "default" : (state.status ?? "default")}
        >
          {flow === "welcome" ? (
            <div className="paysplit-auth-completion grid gap-4">
              <div className="md:hidden">
                <MobileSetupSteps welcome completed={1} />
              </div>
              <div className="hidden gap-4 md:grid md:grid-cols-2">
                <div className="rounded-sm border border-border p-5 max-md:bg-surface">
                  <p className="mb-2 w-fit rounded-lg bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700">
                    Step 1
                  </p>
                  <strong className="block">Profile &amp; Identity Verification</strong>
                  <p className="text-sm text-gray-700">Biometric liveness</p>
                </div>
                <div className="rounded-sm border border-border p-5 max-md:bg-surface">
                  <p className="mb-2 w-fit rounded-lg bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700">
                    Step 2
                  </p>
                  <strong className="block">Setup Checklist</strong>
                  <p className="text-sm text-gray-700">Income, wallets and rules</p>
                </div>
              </div>
              <div className="paysplit-auth-completion-actions flex flex-wrap justify-end gap-2 md:grid md:grid-cols-2 md:border-t md:border-border md:pt-5">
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
                mobileLabel={mobileLabels[flow]}
                renderField={(field) =>
                  field.name === "code" ? <VerificationCodeField error={errors?.code} /> : null
                }
              >
                {flow === "sign-in" ? (
                  <Link
                    href="/forgot-password"
                    className={`inline-flex min-h-11 items-center justify-end text-sm font-medium text-primary-700 ${focus}`}
                  >
                    Forgot password
                  </Link>
                ) : null}
                {flow === "verify-email" ? (
                  <div className="text-center">
                    <p className="text-sm text-field-hint">
                      Didn’t get a code?{" "}
                      <Button variant="text" className="min-h-11 px-1 hover:no-underline" onClick={onResend}>
                        Click to resend
                      </Button>
                    </p>
                  </div>
                ) : null}
              </ScreenForm>
              {flow === "sign-in" ? (
                <BiometricSignInAction
                  {...(biometricSignIn ?? { support: "unavailable", onSignIn: () => undefined })}
                />
              ) : null}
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
              {flow === "sign-in" || flow === "sign-up" ? (
                <p className="mt-3 hidden border-t border-border pt-2 text-center text-sm text-gray-700 md:block">
                  {flow === "sign-in" ? "Don’t have an account?" : "Already have an account?"}{" "}
                  <Link
                    className={`inline-flex min-h-12 items-center font-medium text-primary-700 ${focus}`}
                    href={flow === "sign-in" ? "/sign-up" : "/sign-in"}
                  >
                    {flow === "sign-in" ? "Sign up" : "Sign in"}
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
