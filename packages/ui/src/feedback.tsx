import Image from "next/image";
import type { ReactNode } from "react";
import { TimedToast } from "./timed-toast";

export type StatusTone = "success" | "danger" | "pending" | "neutral" | "info";
const tones: Record<StatusTone, string> = {
  success: "bg-success-bg text-success",
  danger: "bg-danger-bg text-danger",
  pending: "bg-pending-bg text-pending",
  neutral: "bg-gray-50 text-gray-700",
  info: "bg-primary-50 text-primary-800",
};

export function StatusBadge({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex w-fit max-w-full items-center rounded px-1.5 py-1 text-xs leading-[17px] font-medium break-words ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export type EmptyStateProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  illustration?: "history" | "beneficiaries" | ReactNode;
};

export function EmptyState({ title, description, action, illustration = "history" }: EmptyStateProps) {
  return (
    <div className="mx-auto flex min-w-0 max-w-sm flex-col items-center gap-5 px-4 py-10 text-center">
      {illustration === "history" || illustration === "beneficiaries" ? (
        <Image src={`/foundations/empty-${illustration}.svg`} alt="" width={103} height={66} unoptimized />
      ) : (
        illustration
      )}
      <div>
        <p className="text-lg leading-[26px] font-semibold text-charcoal">{title}</p>
        {description ? <p className="mt-1 text-sm text-gray-700">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`h-4 rounded-sm bg-gray-100 motion-safe:animate-pulse ${className}`} />
  );
}

export type ToastProps = {
  tone: StatusTone;
  title: string;
  description?: string;
  open?: boolean;
  onDismiss?: () => void;
  durationMs?: number;
};

export function Toast({ tone, title, description, open = true, onDismiss, durationMs }: ToastProps) {
  const content = (
    <div role={tone === "danger" ? "alert" : "status"} aria-atomic="true">
      {open ? (
        <div
          className={`flex w-full max-w-sm items-start gap-3 rounded-sm border border-border p-3 shadow-sm ${tones[tone]}`}
        >
          <div className="min-w-0 flex-1 break-words">
            <p className="font-semibold text-charcoal">{title}</p>
            {description ? <p className="mt-1 text-sm text-gray-700">{description}</p> : null}
          </div>
          {onDismiss ? (
            <button
              aria-label="Dismiss notification"
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-sm hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary-600"
              onClick={onDismiss}
            >
              <Image src="/foundations/close.svg" alt="" width={24} height={24} unoptimized />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  const duration = durationMs ?? (tone === "success" && onDismiss ? 2500 : 0);
  return open && duration > 0 ? (
    <TimedToast key={`${tone}:${title}:${duration}`} durationMs={duration} onDismiss={onDismiss}>
      {content}
    </TimedToast>
  ) : (
    content
  );
}
