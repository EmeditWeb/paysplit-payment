import { formatPercent } from "@paysplit/ui";
import type { ReactNode } from "react";
import { ActionLink } from "./shared";

const steps = [
  { label: "Sign up Account", detail: "Create your PaySplit account" },
  { label: "Profile & Identity Verification", detail: "Verify using a government-issued ID" },
  { label: "Setup Checklist", detail: "Add salary source and set your first rule." },
] as const;

export function MobileSetupSteps({
  welcome = false,
  completed,
}: {
  welcome?: boolean;
  completed: 1 | 2 | 3;
}) {
  return (
    <ol className="grid list-none gap-3" aria-label="Account setup steps">
      {steps.slice(welcome ? 1 : 0).map(({ label, detail }, index) => {
        const step = welcome ? index + 1 : index;
        const done = !welcome && step < completed;
        const current = step === completed;
        return (
          <li
            key={label}
            aria-current={current ? "step" : undefined}
            className="grid min-h-[108px] gap-2 rounded-[20px] border border-border bg-surface p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium ${current ? "bg-primary-500 text-on-primary" : "bg-gray-50 text-gray-700"}`}
              >
                <span aria-hidden="true">{done ? "✓" : "•"}</span> Step {index + 1}
              </span>
              {done ? (
                <span className="rounded-full bg-success-bg px-2.5 py-1 text-xs font-medium text-success">
                  Done
                </span>
              ) : null}
            </div>
            <div>
              <p className="font-semibold">{label}</p>
              <p className="mt-1 text-sm text-field-hint">
                {welcome ? (index === 0 ? "Biometric liveness" : "Income, wallets and rules") : detail}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const progress = {
  kyc: { done: 1, basisPoints: 3400, href: "/kyc", label: "Continue to KYC" },
  setup: { done: 2, basisPoints: 5000, href: "/setup", label: "Continue to Setup Checklist" },
  verified: { done: 3, basisPoints: 10000, href: "/dashboard", label: "Go to Dashboard" },
} as const;

export function MobileSetupFlow({
  stage,
  completeAction,
}: {
  stage: keyof typeof progress;
  completeAction?: ReactNode;
}) {
  const state = progress[stage];
  return (
    <section className="grid gap-5 md:hidden" aria-label="Account setup progress">
      <div className="paysplit-account-setup-hero grid justify-items-center gap-4 text-center">
        <svg viewBox="0 0 118 118" width="118" height="118" aria-hidden="true" className="overflow-visible">
          <circle
            cx="59"
            cy="59"
            r="53"
            fill="var(--color-surface)"
            stroke="var(--color-primary-100)"
            strokeWidth="10"
          />
          <circle
            cx="59"
            cy="59"
            r="53"
            fill="none"
            stroke="var(--color-primary-500)"
            strokeWidth="10"
            strokeLinecap="round"
            pathLength="10000"
            strokeDasharray={`${state.basisPoints} 10000`}
            transform="rotate(-90 59 59)"
          />
          <text
            x="59"
            y="59"
            textAnchor="middle"
            dominantBaseline="central"
            fill="currentColor"
            fontSize="18"
            fontWeight="600"
          >
            {formatPercent(state.basisPoints)}
          </text>
        </svg>
        <span className="sr-only">{formatPercent(state.basisPoints)} complete</span>
        <div>
          <h2 className="text-xl font-semibold">Complete Account Setup</h2>
          <p className="mx-auto mt-1 max-w-[329px] text-sm text-field-hint">
            {stage === "verified"
              ? "Your account setup is complete."
              : "Verify your account to unlock splitting and get a dedicated account number."}
          </p>
        </div>
      </div>
      <MobileSetupSteps completed={state.done} />
      {stage === "verified" && completeAction ? (
        completeAction
      ) : (
        <ActionLink href={state.href}>{state.label}</ActionLink>
      )}
    </section>
  );
}
