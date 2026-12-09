"use client";

import { Button, KycStepper, Modal, SetupStepper, StatusBadge } from "@paysplit/ui";
import Image from "next/image";
import type { ReactNode } from "react";
import {
  bankFields,
  DestinationForm,
  incomeFields,
  paymentFields,
  RuleForm,
  type RuleOptions,
} from "./forms";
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
import { ThemeToggle } from "./theme-toggle";

export type KycStage = "profile" | "nigeria" | "international" | "verify" | "liveness" | "approved";
const regionChoices = [
  { key: "nigeria", label: "Nigeria Identity" },
  { key: "international", label: "International ID" },
] as const;
const profile: Field[] = [
  {
    name: "country",
    label: "Country",
    options: ["Nigeria", "Ghana", "United Kingdom", "United States", "Other"],
    initial: "Nigeria",
  },
  {
    name: "phoneNumber",
    label: "Mobile Phone Number",
    type: "tel",
    placeholder: "+234 803 456 7890",
    autoComplete: "tel",
  },
];
const nigeria: Field[] = [
  {
    name: "identityMethod",
    label: "Select Identity Verification Method",
    options: ["BVN", "NIN"],
    initial: "BVN",
  },
  {
    name: "identityNumber",
    label: "Identity number",
    placeholder: "e.g. 22234918239",
    pattern: "[0-9]{11}",
    maxLength: 11,
  },
];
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
    phoneHint: string;
    onStageChange: (stage: KycStage) => void;
    onPrevious: () => void;
    onSkip: () => void;
    onResend: () => void;
    onCapture: () => void;
    onClose: () => void;
  };
export function KycScreen({
  stage,
  phoneHint,
  onStageChange,
  onPrevious,
  onSkip,
  onResend,
  onCapture,
  onClose,
  onSubmit,
  errors,
  submitting,
  ...state
}: KycProps) {
  const step = stage === "profile" ? 0 : stage === "approved" ? 3 : stage === "liveness" ? 2 : 1;
  const form = { onSubmit, submitting, ...(errors ? { errors } : {}) };
  const region = stage === "nigeria" || stage === "international";
  const liveness = stage === "liveness" || stage === "approved";
  return (
    <WebFrame active="/dashboard" title="Complete KYC" subtitle="Dashboard / Onboarding">
      <ScreenContent {...state}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,492fr)_minmax(0,860fr)]">
          <Panel title="Verification progress" className="min-h-64">
            <Image
              className="mx-auto my-4"
              src="/screens/kyc.png"
              alt=""
              width={144}
              height={144}
              unoptimized
            />
            <KycStepper layout="compact" currentStep={step} />
            <p className="mx-auto mt-6 max-w-sm text-center text-sm text-gray-700">
              We’ll use your phone number for verification and messages about your account.
            </p>
          </Panel>
          <Panel
            title={
              stage === "profile"
                ? "Profile Basics"
                : region
                  ? "Select Verification Region"
                  : stage === "verify"
                    ? "Verify BVN"
                    : "Biometric Liveness Verification"
            }
            actions={
              <>
                <Button variant="outline" disabled={step === 0} onClick={onPrevious}>
                  Previous
                </Button>
                <Button variant="outline" onClick={onSkip}>
                  Skip step
                </Button>
              </>
            }
          >
            <div className="mx-auto grid w-full max-w-[704px] gap-5 py-5 md:py-10">
              {stage === "profile" ? (
                <>
                  <p className="text-gray-700">
                    Select your operating region and default currency for salary processing.
                  </p>
                  <ScreenForm {...form} fields={profile} label="Continue" />
                </>
              ) : null}
              {region ? (
                <>
                  <p className="text-gray-700">
                    Provide government identification credentials corresponding to your country.
                  </p>
                  <Tabs
                    items={regionChoices}
                    value={stage}
                    onChange={onStageChange}
                    label="Verification region"
                  />
                  <ScreenForm
                    {...form}
                    key={stage}
                    fields={stage === "nigeria" ? nigeria : international}
                    label={stage === "nigeria" ? "Verify identity" : "Submit for verification"}
                  />
                  {stage === "nigeria" ? (
                    <p className="rounded-sm bg-primary-50 p-4 text-sm text-gray-700">
                      Dial *565*0# on your registered mobile number to check your BVN.
                    </p>
                  ) : null}
                </>
              ) : null}
              {stage === "verify" ? (
                <>
                  <p className="text-gray-700">We’ve sent a code to {phoneHint}.</p>
                  <ScreenForm {...form} fields={verification} label="Verify BVN phone number" />
                  <Button variant="text" className="min-h-11 justify-self-start" onClick={onResend}>
                    Didn’t get a code? Click to resend.
                  </Button>
                </>
              ) : null}
              {liveness ? (
                <>
                  <p className="text-gray-700">
                    Ensure you are in good lighting. Look directly into the camera frame.
                  </p>
                  <div className="relative mx-auto grid aspect-[4/3] w-full max-w-md place-items-center overflow-hidden rounded-[20px] bg-gray-850">
                    <Image
                      src="/screens/selfie.jpg"
                      alt="Example face position for liveness verification"
                      fill
                      sizes="(width < 768px) 90vw, 450px"
                      className="object-cover"
                      unoptimized
                    />
                    <div
                      aria-hidden="true"
                      className="relative h-4/5 w-1/2 rounded-[50%] border-2 border-white"
                    />
                  </div>
                  <p className="text-center text-sm">Position your face inside the oval</p>
                  <Button disabled={submitting} onClick={onCapture}>
                    {submitting ? "Verifying…" : "Take shot"}
                  </Button>
                </>
              ) : null}
            </div>
          </Panel>
        </div>
        <Modal
          open={stage === "approved"}
          onClose={onClose}
          title="Identity Approved"
          width={415}
          icon={<Image src="/foundations/step-complete.svg" width={32} height={32} alt="" unoptimized />}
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
  ...state
}: FormContract &
  RuleOptions &
  ScreenState & {
    stage: SetupStage;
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
  return (
    <>
      {background}
      <Modal
        open
        onClose={onClose}
        wide
        headerImageSrc="/screens/modal-header.jpg"
        title="Configure your Salary Partitions"
        description="Add your salary source and choose how to distribute incoming funds."
      >
        <ThemeToggle className="absolute top-4 left-4" />
        <div className="grid gap-5">
          <SetupStepper currentStep={step} />
          <ScreenContent {...state}>
            <h3 className="mb-4 text-lg font-semibold">{setupTitles[stage]}</h3>
            {stage === "income" ? <ScreenForm {...form} fields={incomeFields} label="Continue" /> : null}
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
                {...form}
                kind={stage === "wallet" ? "wallet" : "beneficiary"}
                label={stage === "wallet" ? "Next" : "Create Split Rule"}
              />
            ) : null}
            {stage === "rule" ? (
              <RuleForm {...form} wallets={wallets} beneficiaries={beneficiaries} label="Complete Setup" />
            ) : null}
            {stage === "complete" ? (
              <div className="grid justify-items-center gap-4 py-4 text-center">
                <StatusBadge tone="success">Setup complete</StatusBadge>
                <p>Your salary, wallets and split rule are ready.</p>
                <ActionLink href="/dashboard">Launch Dashboard</ActionLink>
              </div>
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
