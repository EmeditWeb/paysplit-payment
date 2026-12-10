import { formatPercent, MetricCard } from "@paysplit/ui";
import { type ReactNode, useState } from "react";
import { dashboardMoney } from "./dashboard-financials";
import { MobilePager } from "./mobile-app-frame";
import type { DashboardData } from "./overview";
import { focus, formatDate, Panel } from "./shared";

function MobileMetric({
  title,
  value,
  children,
  privateBalance,
}: {
  title: string;
  value: string;
  children: ReactNode;
  privateBalance?: boolean;
}) {
  const [hidden, setHidden] = useState(false);
  return (
    <article className="grid h-full min-h-[139px] min-w-0 content-between gap-1.5 rounded-[20px] border border-primary-100 bg-surface px-3 pt-3 pb-2.5">
      <h3 className="text-sm font-medium">{title}</h3>
      <div className="flex items-center gap-1">
        <p className="min-w-0 text-[clamp(1.625rem,8vw,2rem)] leading-tight font-semibold tabular-nums [overflow-wrap:anywhere]">
          {hidden ? "••••" : value}
        </p>
        {privateBalance ? (
          <button
            type="button"
            className={`grid size-11 shrink-0 place-items-center rounded-full ${focus}`}
            aria-label={hidden ? "Show salary balance" : "Hide salary balance"}
            onClick={() => setHidden(!hidden)}
          >
            <span
              aria-hidden="true"
              className="size-5 bg-current [mask:url(/app-design/dashboard-balance-eye.svg)_center/contain_no-repeat]"
            />
          </button>
        ) : null}
      </div>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2 text-xs text-field-hint">
        {children}
      </div>
    </article>
  );
}

export function DashboardMetrics({ data, onProfile }: { data: DashboardData; onProfile: () => void }) {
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
        <MobileMetric title="Salary Account Balance" value={dashboardMoney(data.balance)} privateBalance>
          <span className="min-w-0 [overflow-wrap:anywhere]">{detail}</span>
          <button
            type="button"
            onClick={onProfile}
            className={`min-h-11 text-primary-700 underline underline-offset-2 ${focus}`}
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
        <MobileMetric title="Total in Wallets" value={dashboardMoney(data.walletBalance)}>
          <span>Active Wallets</span>
          <span>{data.wallets.data.length}</span>
        </MobileMetric>
      ),
    },
    {
      key: "allocation",
      label: "split allocation",
      content: (
        <MobileMetric title="Split Allocation" value={dashboardMoney(data.allocated)}>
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
      <div className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-[minmax(0,1.45fr)_repeat(3,minmax(0,1fr)]">
        <MetricCard label="Salary Account Balance" money={data.balance} detail={detail} onView={onProfile} />
        <MetricCard
          label="Split Allocation"
          money={data.allocated}
          detail="Allocation Rate"
          basisPoints={allocationRate}
        />
        <MetricCard
          label="Total in Wallets"
          money={data.walletBalance}
          detail={`${data.wallets.data.length} active wallets`}
        />
        <Panel title="Expected Next Split Run">
          <p className="text-xl font-semibold">{nextRun}</p>
          <p className="mt-1 text-sm text-gray-700">Fund status</p>
        </Panel>
      </div>
    </div>
  );
}
