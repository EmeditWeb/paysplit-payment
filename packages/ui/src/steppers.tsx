"use client";

import Image from "next/image";
import { useId } from "react";

const kycSteps = [
  { label: "Profile Basics" },
  { label: "Identity Verification" },
  { label: "Biometric Liveness" },
];
const setupSteps = [
  { label: "Income", detail: "Salary Info", icon: "income" },
  { label: "Wallets", detail: "Savings Pocket", icon: "wallets" },
  { label: "Recipients", detail: "Beneficiaries", icon: "recipients" },
  { label: "Rule", detail: "Split Strategy", icon: "rule" },
];

type Step = { label: string; detail?: string; icon?: string };
export type StepperProps = {
  currentStep: number;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  layout?: "responsive" | "compact";
};

function Stepper({
  label,
  steps,
  currentStep,
  collapsed = false,
  onCollapsedChange,
  layout = "responsive",
}: StepperProps & { label: string; steps: readonly Step[] }) {
  const listId = useId();
  const compact = layout === "compact";
  return (
    <section
      aria-label={label}
      className={`relative rounded-2xl border border-primary-50 bg-surface p-3 ${compact ? "" : "md:border-transparent md:bg-transparent"}`}
    >
      {onCollapsedChange ? (
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-controls={listId}
          aria-label={collapsed ? `Expand ${label}` : `Collapse ${label}`}
          onClick={() => onCollapsedChange(!collapsed)}
          className={`absolute top-1.5 right-1.5 grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-primary-600 ${compact ? "" : "md:hidden"}`}
        >
          <span
            className={`grid size-8 place-items-center rounded-full border border-gray-100 ${collapsed ? "rotate-180" : ""}`}
          >
            <Image src="/foundations/step-chevron.svg" width={16} height={16} alt="" unoptimized />
          </span>
        </button>
      ) : null}
      <ol
        id={listId}
        className={`m-0 flex list-none p-0 ${collapsed ? "flex-row items-center gap-1" : "flex-col gap-6"} ${compact ? "" : "md:flex-row md:items-start md:justify-center md:gap-0"}`}
      >
        {steps.map(({ label, detail, icon }, index) => {
          const complete = index < currentStep;
          const current = index === currentStep;
          const started = complete || current;
          return (
            <li
              key={label}
              aria-current={current ? "step" : undefined}
              className={`relative flex min-w-0 items-start gap-1.5 ${compact ? "" : "md:w-32 md:flex-col md:items-center md:text-center"}`}
            >
              {icon ? (
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-lg border ${started ? "border-primary-150 bg-primary-100 text-primary-500" : "border-gray-300 text-gray-300"} ${compact ? "" : "md:size-12 md:rounded-sm"}`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-4 bg-current ${compact ? "" : "md:size-6"}`}
                    style={{ mask: `url("/foundations/${icon}.svg") center / contain no-repeat` }}
                  />
                </span>
              ) : complete ? (
                <Image
                  src="/foundations/step-complete.svg"
                  alt=""
                  width={32}
                  height={32}
                  className="shrink-0"
                  unoptimized
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={`grid size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold ${current ? "border-primary-600 bg-primary-100 text-primary-700" : "border-gray-300 text-gray-700"}`}
                >
                  {index + 1}
                </span>
              )}
              <span
                className={`${collapsed ? (compact ? "sr-only" : "sr-only md:not-sr-only") : "pt-1"} min-w-0 break-words ${started ? "text-primary-700" : "text-charcoal"}`}
              >
                <span className="block text-sm font-medium">{label}</span>
                {detail ? <span className="block text-xs text-gray-700">{detail}</span> : null}
                {complete ? <span className="sr-only">, completed</span> : null}
              </span>
              {index < steps.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={`${started ? "bg-primary-600" : "bg-gray-300"} rounded-full ${collapsed ? (icon ? "mt-[15px] h-0.5 w-5" : "mt-[15px] h-0.5 w-7") : "absolute top-[34px] left-[15px] h-4 w-0.5"} ${compact ? "" : `md:absolute ${icon ? "md:top-[23px] md:left-[calc(50%+27px)] md:w-[74px]" : "md:top-[15px] md:left-[calc(50%+19px)] md:w-[90px]"} md:mt-0 md:h-0.5`}`}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function KycStepper(props: StepperProps & { currentStep: 0 | 1 | 2 | 3 }) {
  return <Stepper {...props} label="KYC progress" steps={kycSteps} />;
}

export function SetupStepper(props: StepperProps & { currentStep: 0 | 1 | 2 | 3 | 4 }) {
  return <Stepper {...props} label="Setup progress" steps={setupSteps} />;
}
