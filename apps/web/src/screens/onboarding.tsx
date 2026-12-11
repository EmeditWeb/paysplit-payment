"use client";

import { Button, KycStepper, Modal, SetupStepper, StatusBadge } from "@paysplit/ui";
import Image from "next/image";
import type { ReactNode } from "react";
import { useCompletionSound } from "./completion-sound";
import {
  type BankOptions,
  bankFields,
  DestinationForm,
  incomeFields,
  paymentFields,
  RuleForm,
  type RuleOptions,
  withInitial,
} from "./forms";
import styles from "./kyc.module.css";
import { type KycIdentityMethod, KycNigeriaForm } from "./kyc-nigeria-form";
import { KycProfileForm } from "./kyc-profile-form";
import { MobileSetupFlow } from "./mobile-setup-flow";
import { PaySplitCardArtwork } from "./paysplit-card-art";
import {
  ActionLink,
  type Field,
  type FormContract,
  focus,
  Panel,
  ScreenContent,
  ScreenForm,
  type ScreenState,
  Tabs,
  WebFrame,
} from "./shared";
import { VerificationCodeField } from "./verification-code-field";

export type KycStage = "profile" | "nigeria" | "international" | "verify" | "liveness" | "approved";
const regionChoices = [
  { key: "nigeria", label: "Nigeria Identity" },
  { key: "international", label: "International ID" },
] as const;
const international: Field[] = [
  {
    name: "identityMethod",
    label: "Select Identity Verification Method",
    options: ["Passport", "Driver’s License"],
    initial: "Passport",
  },
  {
    name: "identityDocument",
    label: "Upload identity document",
    type: "file",
    hint: "PNG or JPG, up to 2 MB.",
  },
];
const verification: Field[] = [
  {
    name: "code",
    label: "Verification code",
    autoComplete: "one-time-code",
    pattern: "[0-9]{6}",
    maxLength: 6,
    placeholder: "000000",
  },
];

type KycProps = FormContract &
  ScreenState & {
    stage: KycStage;
    identityMethod?: KycIdentityMethod;
    codeSent?: boolean;
    phoneHint: string;
    onStageChange: (stage: KycStage) => void;
    onPrevious: () => void;
    onSkip: () => void;
    onResend: () => void;
    onCapture: () => void;
    onClose: () => void;
    /** The live camera view, filling the oval. */
    camera?: ReactNode;
    /** The instruction to follow now, shown under the oval. */
    livenessPrompt?: string;
    captureLabel?: string;
    /** Test-mode ID numbers, offered on the BVN/NIN step. */
    testNumbers?: Record<KycIdentityMethod, string> | undefined;
  };
export function KycScreen({
  stage,
  identityMethod = "BVN",
  codeSent = true,
  phoneHint,
  onStageChange,
  onPrevious,
  onSkip,
  onResend,
  onCapture,
  onClose,
  camera,
  livenessPrompt = "Keep your face within the frame and follow the instructions.",
  captureLabel = "Take shot",
  testNumbers,
  onSubmit,
  errors,
  submitting,
  ...state
}: KycProps) {
  const step = stage === "profile" ? 0 : stage === "approved" ? 3 : stage === "liveness" ? 2 : 1;
  const form = { onSubmit, submitting, ...(errors ? { errors } : {}) };
  const region = stage === "nigeria" || stage === "international";
  const liveness = stage === "liveness" || stage === "approved";
  useCompletionSound(stage === "approved");
  return (
    <WebFrame
      active="/dashboard"
      title="Complete KYC"
      subtitle="Dashboard / Onboarding"
      mobile={{
        title: "Profile Verification",
        back: step === 0 ? "/dashboard" : onPrevious,
        hideNavigation: true,
      }}
    >
      <ScreenContent {...state}>
        <div className={`${styles.grid} mx-auto grid gap-3.5 md:grid-cols-[minmax(0,492fr)_minmax(0,860fr)]`}>
          <Panel
            title="Verification progress"
            className={`${styles.panel} ${styles.progress} ${styles.desktopProgress} hidden md:block`}
          >
            <Image
              className="mx-auto my-3.5 hidden lg:block"
              src="/screens/kyc.png"
              alt=""
              width={118}
              height={118}
              unoptimized
            />
            <KycStepper layout="compact" currentStep={step} />
            <p className="mx-auto mt-5 hidden max-w-sm text-center text-sm text-gray-700 lg:block">
              We’ll use your phone number for verification and messages about your account.
            </p>
          </Panel>
          <div className={`${styles.progress} md:hidden`}>
            <KycStepper layout="compact" currentStep={step} />
          </div>
          <section
            className={`${styles.formPanel} min-w-0 rounded-[20px] md:border md:border-border md:bg-gray-50 md:p-2`}
          >
            <div className="hidden min-h-11 items-center justify-between gap-2 px-2 md:flex">
              <Button variant="text" size="sm" disabled={step === 0} onClick={onPrevious}>
                <span aria-hidden="true">‹</span> Previous
              </Button>
              <Button variant="text" size="sm" onClick={onSkip}>
                Skip step <span aria-hidden="true">›</span>
              </Button>
            </div>
            <div className="rounded-[18px] md:h-[calc(100%-2.75rem)] md:border md:border-border md:bg-surface">
              <div
                className={`${styles.fields} mx-auto grid w-full max-w-[700px] content-start gap-4 py-4 md:min-h-[680px] md:px-8 md:py-12`}
              >
                <h2 className="text-lg font-semibold md:text-[26px] md:leading-tight">
                  {stage === "profile"
                    ? "Profile Basics"
                    : region
                      ? "Select Verification Region"
                      : stage === "verify"
                        ? `Verify ${identityMethod}`
                        : "Biometric Liveness Verification"}
                </h2>
                {stage === "profile" ? (
                  <>
                    <p className="text-gray-700">
                      Choose your country and enter the mobile number you’ll use for verification.
                    </p>
                    <KycProfileForm {...form} />
                  </>
                ) : null}
                {region ? (
                  <>
                    <p className="text-gray-700">
                      Provide government identification credentials corresponding to your country.
                    </p>
                    <div className="md:hidden">
                      <Tabs
                        items={regionChoices}
                        value={stage}
                        onChange={onStageChange}
                        label="Verification region"
                      />
                    </div>
                    <fieldset
                      aria-label="Verification region"
                      className="hidden gap-3 md:grid lg:grid-cols-2"
                    >
                      {regionChoices.map(({ key, label }) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={stage === key}
                          onClick={() => onStageChange(key)}
                          className={`flex min-h-16 items-center justify-between gap-2 rounded-xl border border-border px-3 text-left text-sm aria-pressed:border-charcoal ${focus}`}
                        >
                          <span>
                            <span className="block font-medium">{label}</span>
                            <span className="block text-xs text-field-hint">
                              {key === "nigeria" ? "BVN or NIN" : "Passport or Driver’s License"}
                            </span>
                          </span>
                          <span
                            aria-hidden="true"
                            className={`size-3.5 shrink-0 rounded-full border border-border ${stage === key ? "border-charcoal bg-charcoal" : ""}`}
                          />
                        </button>
                      ))}
                    </fieldset>
                    {stage === "nigeria" ? (
                      <KycNigeriaForm {...form} initialMethod={identityMethod} testNumbers={testNumbers} />
                    ) : (
                      <ScreenForm {...form} fields={international} label="Submit for verification" />
                    )}
                  </>
                ) : null}
                {stage === "verify" ? (
                  <>
                    <p className="text-gray-700">
                      {codeSent
                        ? `Enter the code sent to ${phoneHint} to verify your ${identityMethod}.`
                        : `Verification codes for ${identityMethod} are not available yet.`}
                    </p>
                    <ScreenForm
                      {...form}
                      fields={verification}
                      label={`Verify ${identityMethod}`}
                      renderField={() => <VerificationCodeField error={errors?.code} />}
                    />
                    <p className="text-sm text-field-hint">
                      Didn’t get a code?{" "}
                      <Button variant="text" className="min-h-11 px-1 hover:no-underline" onClick={onResend}>
                        Click to resend
                      </Button>
                    </p>
                  </>
                ) : null}
                {liveness ? (
                  <div className="grid gap-4">
                    <p className="text-sm text-field-hint">
                      Ensure you are in good lighting. Look directly into the camera frame.
                    </p>
                    <div className="grid place-items-center rounded-xl md:bg-gray-50 md:py-5">
                      <div className="relative mx-auto grid aspect-[272/380] w-full max-w-[272px] place-items-center overflow-hidden rounded-[48%] border border-primary-150 bg-primary-50">
                        {camera}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none relative h-3/4 w-3/4 rounded-[50%] border-2 border-dashed border-primary-600"
                        />
                      </div>
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-medium">Position your face inside the oval</p>
                      <p className="mx-auto mt-1 max-w-[17rem] text-sm text-gray-700" aria-live="polite">
                        {livenessPrompt}
                      </p>
                    </div>
                    <Button className="h-12" disabled={submitting} onClick={onCapture}>
                      {submitting ? "Verifying…" : captureLabel}
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        </div>
        <Modal
          open={stage === "approved"}
          mobilePage
          mobileIcon
          onClose={onClose}
          title="Identity Approved"
          className="paysplit-confirmed-dialog paysplit-identity-completion"
          width={415}
          icon={
            <Image
              className="relative z-10 md:size-28"
              src="/app-design/onboarding-badge.svg"
              width={80}
              height={80}
              alt=""
              unoptimized
            />
          }
          description="Your identity and liveness check have been authenticated by the provider."
          actions={<ActionLink href="/setup">Continue to Setup Checklist</ActionLink>}
        >
          <div className="text-center">
            <StatusBadge tone="success">Verification complete</StatusBadge>
          </div>
        </Modal>
      </ScreenContent>
    </WebFrame>
  );
}

export type SetupStage = "income" | "bank" | "card" | "wallet" | "recipient" | "rule" | "complete";
const paymentChoices = [
  { key: "bank", label: "Link a bank account" },
  { key: "card", label: "Link a debit card" },
] as const;
const setupTitles: Record<SetupStage, string> = {
  income: "Salary information",
  bank: "Add a payment method",
  card: "Add a payment method",
  wallet: "Create First Wallet",
  recipient: "Create First Recipient / Beneficiary",
  rule: "Create First Split Rule",
  complete: "Setup complete",
};
export function SetupScreen({
  stage,
  verified = true,
  background,
  onStageChange,
  onPrevious,
  onSkip,
  onClose,
  wallets,
  beneficiaries,
  onSubmit,
  errors,
  submitting,
  banks,
  testAccount,
  initial,
  ...state
}: FormContract &
  RuleOptions &
  BankOptions &
  ScreenState & {
    /** What is already saved for each stage, so going back edits it. */
    initial?: Partial<Record<SetupStage, Record<string, string>>>;
    stage: SetupStage;
    /** false while the member can set up but not move money yet. */
    verified?: boolean;
    background: ReactNode;
    onStageChange: (stage: SetupStage) => void;
    onPrevious: () => void;
    onSkip: () => void;
    onClose: () => void;
  }) {
  const step =
    stage === "complete" ? 4 : stage === "rule" ? 3 : stage === "recipient" ? 2 : stage === "wallet" ? 1 : 0;
  const form = { onSubmit, submitting, ...(errors ? { errors } : {}) };
  const payment = stage === "bank" || stage === "card";
  useCompletionSound(stage === "complete" || (payment && state.status === "success"));
  return (
    <>
      {background}
      <Modal
        open
        mobilePage
        className={
          stage === "complete"
            ? "paysplit-mobile-account-setup paysplit-setup-dialog"
            : "paysplit-setup-dialog"
        }
        onClose={onClose}
        wide
        headerImageSrc="/screens/modal-header.jpg"
        title="Configure your Salary Partitions"
        description="Complete your salary setup to activate automated payroll distribution."
      >
        <div className="grid gap-5">
          <div className={`paysplit-mobile-setup-progress ${stage === "complete" ? "hidden md:block" : ""}`}>
            <SetupStepper currentStep={step} />
          </div>
          <ScreenContent {...state}>
            <h3 className={`mb-4 text-lg font-semibold ${stage === "complete" ? "hidden md:block" : ""}`}>
              {setupTitles[stage]}
            </h3>
            {stage === "income" ? (
              <ScreenForm
                {...form}
                twoColumns
                fields={withInitial(incomeFields, initial?.income)}
                label="Next"
                secondary={
                  <Button className="hidden grow md:inline-flex" variant="outline" onClick={onSkip}>
                    Skip
                  </Button>
                }
              />
            ) : null}
            {payment ? (
              <div className="grid gap-4">
                <Tabs items={paymentChoices} value={stage} onChange={onStageChange} label="Payment method" />
                <p className="text-sm text-gray-700">
                  {stage === "bank"
                    ? "Set up a direct debit so you can add money straight from your bank account."
                    : "Verify your card with a one-time charge of ₦100. It is added to your remaining balance."}
                </p>
                {stage === "card" ? <PaySplitCardArtwork placement="setup" /> : null}
                <ScreenForm
                  key={stage}
                  {...form}
                  fields={stage === "bank" ? bankFields : paymentFields}
                  label={stage === "bank" ? "Link Bank Account" : "Link Card"}
                  secondary={
                    <Button variant="outline" onClick={onSkip}>
                      Skip
                    </Button>
                  }
                />
              </div>
            ) : null}
            {stage === "wallet" || stage === "recipient" ? (
              <DestinationForm
                key={stage}
                {...form}
                {...(banks ? { banks } : {})}
                testAccount={testAccount}
                initial={initial?.[stage]}
                kind={stage === "wallet" ? "wallet" : "beneficiary"}
                label={stage === "wallet" ? "Next" : "Create Split Rule"}
              />
            ) : null}
            {stage === "rule" ? (
              <RuleForm {...form} wallets={wallets} beneficiaries={beneficiaries} label="Complete Setup" />
            ) : null}
            {stage === "complete" ? (
              <>
                <MobileSetupFlow stage={verified ? "verified" : "kyc"} setupDone />
                <div className="hidden justify-items-center gap-4 py-4 text-center md:grid">
                  <StatusBadge tone="success">Setup complete</StatusBadge>
                  <p>
                    {verified
                      ? "Your salary, wallets and split rule are ready."
                      : "Your split is saved. It turns on when your identity is verified."}
                  </p>
                  <ActionLink href={verified ? "/dashboard" : "/kyc"}>
                    {verified ? "Launch Dashboard" : "Verify your identity"}
                  </ActionLink>
                </div>
              </>
            ) : null}
          </ScreenContent>
          {stage !== "income" && stage !== "complete" ? (
            <button
              type="button"
              className={`min-h-11 justify-self-start px-2 text-sm font-medium text-primary-700 ${focus}`}
              onClick={onPrevious}
            >
              Go Back
            </button>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
