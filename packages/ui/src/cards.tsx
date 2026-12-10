import Image from "next/image";
import type { ReactNode } from "react";
import { formatMoney, formatPercent, type Money } from "./format";
import { ScrollReveal } from "./scroll-reveal";

export function Card({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <ScrollReveal className="min-w-0 rounded-[20px] border border-border bg-surface p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold break-words text-charcoal">{title}</h2>
        {actions}
      </div>
      {children}
    </ScrollReveal>
  );
}

export type MetricCardProps = {
  label: string;
  money: Money;
  detail?: string;
  basisPoints?: number;
  onView?: () => void;
};

export function MetricCard({ label, money, detail, basisPoints, onView }: MetricCardProps) {
  return (
    <ScrollReveal
      as="article"
      className="relative flex min-h-[168px] min-w-0 flex-col justify-between gap-2 rounded-[20px] bg-linear-to-br from-gray-50 to-primary-50 p-5"
    >
      <h3 className={`text-base break-words ${onView ? "pr-10" : ""}`}>{label}</h3>
      {onView ? (
        <button
          type="button"
          aria-label={`View ${label}`}
          onClick={onView}
          className="absolute top-2 right-2 grid size-11 place-items-center rounded-sm hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary-600"
        >
          <Image src="/foundations/arrow-right.svg" alt="" width={18} height={18} unoptimized />
        </button>
      ) : null}
      <p className="text-2xl font-semibold break-words tabular-nums">{formatMoney(money)}</p>
      {detail || basisPoints !== undefined ? (
        <div className="flex flex-wrap justify-between gap-x-2 text-sm text-gray-700">
          {detail ? <span>{detail}</span> : null}
          {basisPoints !== undefined ? <span>{formatPercent(basisPoints)}</span> : null}
        </div>
      ) : null}
    </ScrollReveal>
  );
}

export function NotificationCard({
  children,
  onView,
  stacked = false,
}: {
  children: ReactNode;
  onView?: () => void;
  stacked?: boolean;
}) {
  return (
    <div className={`relative w-full max-w-[469px] ${stacked ? "pb-[54px] pl-[6%]" : ""}`}>
      {stacked ? (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-[20px] before:absolute before:inset-[18%_0_0_12%] before:-rotate-3 before:rounded-[20px] before:bg-primary-850/50 after:absolute after:inset-[8%_4%_8%_6%] after:rotate-3 after:rounded-[20px] after:bg-primary-850/70"
        />
      ) : null}
      <article className="relative min-h-[230px] max-w-[329px] rounded-[20px] bg-[radial-gradient(ellipse_at_top_right,var(--color-primary-850),black_80%)] p-5 text-white sm:min-h-[323px]">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h3 className="flex items-center gap-[7px] text-sm font-normal">
            <Image src="/foundations/notification-card.svg" alt="" width={14} height={14} unoptimized />
            Notification
          </h3>
          {onView ? (
            <button
              type="button"
              onClick={onView}
              className="-my-3 inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-sm text-sm text-primary-400 hover:underline focus-visible:outline-2 focus-visible:outline-primary-400"
            >
              View{" "}
              <Image src="/foundations/notification-link.svg" alt="" width={14} height={14} unoptimized />
            </button>
          ) : null}
        </div>
        <div className="mt-12 text-lg break-words">{children}</div>
      </article>
    </div>
  );
}

const walletSymbols = {
  vacation: "/foundations/wallet-vacation.svg",
  emergency: "/foundations/wallet-emergency.svg",
  investment: "/foundations/wallet-investment.svg",
} as const;

export function WalletSymbol({ category }: { category: string }) {
  const key = category.trim().toLowerCase() as keyof typeof walletSymbols;
  const icon = walletSymbols[key] ?? "/foundations/wallets.svg";
  return <Image src={icon} className="brightness-0 invert" width={22} height={22} alt="" unoptimized />;
}
