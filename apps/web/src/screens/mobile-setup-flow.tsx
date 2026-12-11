import { buttonClass, formatPercent } from "@paysplit/ui";
import Link from "next/link";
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
  setupDone = false,
}: {
  welcome?: boolean;
  completed: 1 | 2 | 3;
  /** The last step can be finished before the identity check. */
  setupDone?: boolean;
}) {
  return (
    <ol className="grid list-none gap-2.5" aria-label="Account setup steps">
      {steps.slice(welcome ? 1 : 0).map(({ label, detail }, index) => {
        const step = welcome ? index + 1 : index;
        const done = !welcome && (step < completed || (setupDone && step === 2));
        const current = step === completed;
        return (
          <li
            key={label}
            aria-current={current ? "step" : undefined}
            className="grid gap-1.5 rounded-2xl border border-border bg-surface px-3 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex min-h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium ${current ? "bg-primary-500 text-on-primary" : "bg-gray-50 text-gray-700"}`}
              >
                <span aria-hidden="true">{done ? "✓" : "•"}</span> Step {index + 1}
              </span>
              {done ? (
                <span className="rounded-full bg-success-bg px-2 py-1 text-[11px] font-medium text-success">
                  Done
                </span>
              ) : null}
            </div>
            <div>
              <p className="text-sm leading-5 font-semibold">{label}</p>
              <p className="mt-0.5 text-[13px] leading-[18px] text-field-hint">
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
  setupDone = false,
}: {
  stage: keyof typeof progress;
  completeAction?: ReactNode;
  setupDone?: boolean;
}) {
  const state = progress[stage];
  return (
    <section
      className="paysplit-account-setup-flow grid gap-3.5 md:hidden"
      aria-label="Account setup progress"
    >
      <div className="paysplit-account-setup-hero grid justify-items-center gap-2.5 text-center">
        <svg
          viewBox="0 0 118 118"
          width="118"
          height="118"
          aria-hidden="true"
          className="paysplit-setup-ring"
        >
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
          <h2 className="text-lg leading-6 font-semibold">Complete Account Setup</h2>
          <p className="mx-auto mt-1 max-w-[300px] text-[13px] leading-[18px] text-field-hint">
            {stage === "verified"
              ? "Your account setup is complete."
              : "Verify your account to unlock splitting and get a dedicated account number."}
          </p>
        </div>
      </div>
      <MobileSetupSteps completed={state.done} setupDone={setupDone} />
      {stage === "verified" && completeAction ? (
        completeAction
      ) : (
        <>
          <ActionLink href={state.href}>{state.label}</ActionLink>
          {stage === "kyc" && !setupDone ? (
            <ActionLink outline href="/setup">
              Set up your split first
            </ActionLink>
          ) : null}
        </>
      )}
    </section>
  );
}

export function DesktopSetupFlow({ stage }: { stage: keyof typeof progress }) {
  const { done, basisPoints } = progress[stage];
  const steps = [
    { label: "Signup Account", detail: "Create your PaySplit account", href: "/sign-up" },
    { label: "Complete KYC", detail: "Verify using a government-issued ID", href: "/kyc" },
    { label: "Setup Checklist", detail: "Add salary source and set your first rule.", href: "/setup" },
  ];
  return (
    <div className="hidden overflow-hidden rounded-[20px] border border-border bg-surface md:block">
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-4 border-b border-border p-5">
        <div>
          <p className="text-xl leading-tight font-semibold">Complete your account setup</p>
          <p className="mt-2 text-xs leading-snug text-gray-700">
            Verify your account to upgrade to Tier 2, unlock splitting, and get a dedicated account number.
          </p>
        </div>
        <div
          className="grid aspect-square place-items-center rounded-full"
          style={{
            background: `conic-gradient(var(--color-primary-500) ${basisPoints / 100}%, var(--color-primary-50) 0)`,
          }}
        >
          <span className="grid size-3/5 place-items-center rounded-full bg-surface text-base font-medium">
            {formatPercent(basisPoints)}
          </span>
        </div>
      </div>
      <ol className="grid list-none gap-3 p-5">
        {steps.map(({ label, detail, href }, index) => (
          <li
            key={href}
            className="flex items-center justify-between gap-2 rounded-2xl border border-border px-3 py-2.5"
          >
            <div>
              <p className="text-sm font-medium">{label}</p>
              <p className="mt-1 text-xs text-field-hint">{detail}</p>
            </div>
            {index < done ? (
              <span className="flex items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1 text-xs text-field-hint">
                <span className="text-success" aria-hidden="true">
                  ✓
                </span>{" "}
                Done
              </span>
            ) : (
              <Link href={href} aria-label={`Start ${label}`} className={buttonClass({ size: "sm" })}>
                Start
              </Link>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
