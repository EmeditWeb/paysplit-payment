import { formatPercent, StatusBadge } from "@paysplit/ui";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { balanceHiddenCookie } from "./balance-cookie";
import { dashboardMoney } from "./dashboard-financials";
import { MobilePager } from "./mobile-app-frame";
import type { DashboardData } from "./overview";
import { RollingNumber } from "./rolling-number";
import { focus, formatDate } from "./shared";

function BalanceVisibility({ hidden, onToggle }: { hidden: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      data-guide-anchor="salary-balance"
      aria-label="Hide salary balance"
      aria-pressed={hidden}
      onClick={onToggle}
      className={`inline-grid size-11 shrink-0 place-items-center rounded-full text-primary-700 hover:bg-primary-50 ${focus}`}
    >
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {hidden ? (
          <path d="M4 10c2.3 3 5 4.4 8 4.4s5.7-1.4 8-4.4m-13.5 3.3-1.7 2.5M12 14.5V18m5.5-4.7 1.7 2.5" />
        ) : (
          <>
            <path d="M3.2 12S6.3 7.1 12 7.1 20.8 12 20.8 12 17.7 16.9 12 16.9 3.2 12 3.2 12Z" />
            <circle cx="12" cy="12" r="2" />
          </>
        )}
      </svg>
    </button>
  );
}

function MobileMetric({
  title,
  value,
  children,
  headerAction,
}: {
  title: string;
  value: ReactNode;
  children: ReactNode;
  headerAction?: ReactNode;
}) {
  return (
    <article className="grid h-full min-h-[139px] min-w-0 content-between gap-1.5 rounded-[20px] border border-primary-100 bg-surface px-3 pt-3 pb-2.5">
      <div className="flex items-center gap-1">
        <h3 className={`text-sm font-medium ${headerAction ? "text-primary-700" : "text-field-label"}`}>
          {title}
        </h3>
        {headerAction ? <span className="-my-3">{headerAction}</span> : null}
      </div>
      <p className="min-w-0 text-[clamp(1.625rem,8vw,2rem)] leading-tight font-semibold tabular-nums text-charcoal [overflow-wrap:anywhere]">
        {value}
      </p>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2 text-xs text-field-hint">
        {children}
      </div>
    </article>
  );
}

function DesktopMetric({
  title,
  value,
  children,
  headerAction,
  href,
}: {
  title: string;
  value: ReactNode;
  children: ReactNode;
  headerAction?: ReactNode;
  href?: string;
}) {
  return (
    <article
      className={`flex min-h-[168px] min-w-0 flex-col justify-between rounded-[18px] px-4 py-5 xl:px-5 ${headerAction ? "bg-transparent px-0 xl:px-0" : "bg-linear-to-b from-primary-50 via-primary-50/45 to-canvas"}`}
    >
      <div className="flex min-h-11 items-center gap-1">
        <h2 className={`text-sm font-medium ${headerAction ? "text-primary-700" : "text-field-label"}`}>
          {title}
        </h2>
        {headerAction ? <span className="-my-3">{headerAction}</span> : null}
        {href ? (
          <Link
            href={href}
            aria-label={`View ${title.toLowerCase()}`}
            className={`ml-auto grid size-11 shrink-0 place-items-center rounded-lg text-field-hint hover:bg-surface ${focus}`}
          >
            <span aria-hidden="true" className="size-2 rotate-45 border-t-2 border-r-2" />
          </Link>
        ) : null}
      </div>
      <p
        className={`mt-4 min-w-0 leading-tight font-semibold tabular-nums text-charcoal [overflow-wrap:anywhere] ${headerAction ? "text-[clamp(1.8rem,3.5vw,3rem)]" : "text-[clamp(1.12rem,2.05vw,2rem)]"}`}
      >
        {value}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-field-hint">
        {children}
      </div>
    </article>
  );
}

export function DashboardMetrics({ data, onProfile }: { data: DashboardData; onProfile: () => void }) {
  const [balanceHidden, setBalanceHidden] = useState(data.balanceHidden ?? false);
  const balance = balanceHidden ? "****" : dashboardMoney(data.balance);
  function toggle() {
    const hidden = !balanceHidden;
    setBalanceHidden(hidden);
    // Remembered on this device for a year. The dashboard page reads it before it draws anything.
    document.cookie = `${balanceHiddenCookie}=${hidden ? "1" : "0"}; path=/; max-age=31536000; samesite=lax; secure`;
  }
  const visibility = <BalanceVisibility hidden={balanceHidden} onToggle={toggle} />;

  const detail =
    data.salaryAccount.status === "pending"
      ? "Account pending"
      : `••••${data.salaryAccount.accountNumber.slice(-4)} ${data.salaryAccount.name}`;
  const allocationRate = data.parts
    .filter((part) => part.tone !== "gray")
    .reduce((total, part) => total + part.basisPoints, 0);
  const nextRun = data.nextSplitAt ? formatDate(data.nextSplitAt) : "Awaiting salary";
  const slides = [
    {
      key: "balance",
      label: "salary account balance",
      content: (
        <MobileMetric
          title="Salary Account Balance"
          value={<RollingNumber value={balance} />}
          headerAction={visibility}
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">{detail}</span>
          <button
            type="button"
            data-guide-anchor="account-details"
            onClick={onProfile}
            className={`min-h-11 font-medium text-primary-700 no-underline hover:text-primary-600 ${focus}`}
          >
            View Account Details
          </button>
        </MobileMetric>
      ),
    },
    {
      key: "wallets",
      label: "wallet balance",
      content: (
        <MobileMetric
          title="Total in Wallets"
          value={<RollingNumber value={dashboardMoney(data.walletBalance)} />}
        >
          <span>Active Wallets</span>
          <span>{data.wallets.data.length}</span>
        </MobileMetric>
      ),
    },
    {
      key: "allocation",
      label: "split allocation",
      content: (
        <MobileMetric
          title="Split Allocation"
          value={<RollingNumber value={dashboardMoney(data.allocated)} />}
        >
          <span>Allocation Rate</span>
          <span className="font-medium text-primary-700">{formatPercent(allocationRate)} of Salary</span>
        </MobileMetric>
      ),
    },
    {
      key: "next",
      label: "next split",
      content: (
        <MobileMetric title="Expected Next Split Run" value={nextRun}>
          <span>Fund Status</span>
          <span>{data.nextSplitAt ? "Scheduled" : "Awaiting salary"}</span>
        </MobileMetric>
      ),
    },
  ];

  return (
    <div className="min-w-0 max-md:relative max-md:z-10 max-md:-mt-9">
      <MobilePager label="Salary summary" slides={slides} stableHeight />
      <div className="hidden gap-5 md:grid md:grid-cols-2 lg:grid-cols-[minmax(0,1.46fr)_repeat(3,minmax(0,1fr))]">
        <DesktopMetric
          title="Salary Account Balance"
          value={<RollingNumber value={balance} />}
          headerAction={visibility}
        >
          <span>{detail}</span>
          <button
            type="button"
            data-guide-anchor="account-details"
            onClick={onProfile}
            className={`-my-2 inline-flex min-h-11 items-center font-medium text-primary-700 no-underline hover:text-primary-600 ${focus}`}
          >
            View Account Details
          </button>
        </DesktopMetric>
        <DesktopMetric
          title="Split Allocation"
          value={<RollingNumber value={dashboardMoney(data.allocated)} />}
          href="/split-rules"
        >
          <span>{data.parts.length ? "Allocation Rate" : "No set rule"}</span>
          {data.parts.length ? (
            <span className="text-success">
              <span aria-hidden="true">↑ </span>
              {formatPercent(allocationRate)} of Salary
            </span>
          ) : null}
        </DesktopMetric>
        <DesktopMetric
          title="Total in Wallets"
          value={<RollingNumber value={dashboardMoney(data.walletBalance)} />}
          href="/destinations"
        >
          <span>Active wallets</span>
          <span>
            {data.wallets.data.filter(({ target }) => target.amountMinor > 0).length} target wallets
          </span>
        </DesktopMetric>
        <DesktopMetric title="Expected Next Split Run" value={nextRun} href="/split-rules">
          <span>Fund status</span>
          <StatusBadge tone={data.nextSplitAt ? "info" : "neutral"}>
            {data.nextSplitAt ? "Scheduled" : "Unavailable"}
          </StatusBadge>
        </DesktopMetric>
      </div>
    </div>
  );
}
