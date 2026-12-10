"use client";

import {
  Avatar,
  Button,
  type CursorPage,
  EmptyState,
  formatMoney,
  formatPercent,
  MetricCard,
  Modal,
  type Money,
  StatusBadge,
} from "@paysplit/ui";
import Image from "next/image";
import { useState } from "react";
import { DashboardNotifications, notificationTitle } from "./dashboard-notifications";
import type { Account, CashPeriod, Transaction, Wallet } from "./fixtures";
import { Ledger } from "./ledger";
import { DashboardMetrics } from "./mobile-dashboard-metrics";
import { MobileSetupFlow } from "./mobile-setup-flow";
import { PaySplitCardArtwork } from "./paysplit-card-art";
import {
  ActionLink,
  Details,
  focus,
  formatDate,
  Panel,
  ScreenContent,
  type ScreenState,
  useGate,
  useMember,
  WebFrame,
} from "./shared";

export type Partition = { label: string; money: Money; basisPoints: number; tone: "blue" | "green" | "gray" };
const fills = {
  blue: "var(--color-primary-500)",
  green: "var(--paysplit-chart-secondary, var(--color-primary-850))",
  gray: "var(--color-primary-100)",
};

export function CashFlow({
  periods,
  balance,
  changeBasisPoints,
}: {
  periods: readonly CashPeriod[];
  balance: Money;
  changeBasisPoints: number;
}) {
  const max = Math.max(
    1,
    ...periods.flatMap((period) => [period.wallet.amountMinor, period.beneficiary.amountMinor]),
  );
  const [selected, setSelected] = useState<number | null>(null);
  const period = selected === null ? undefined : periods[selected];
  return (
    <Panel title="Salary Allocation & Split Cash Flow" className="min-h-[350px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-2xl font-semibold">{formatMoney(balance)}</p>
          <p className="mt-1 text-sm text-gray-700">
            <StatusBadge tone={changeBasisPoints >= 0 ? "success" : "danger"}>
              {formatPercent(changeBasisPoints)}
            </StatusBadge>{" "}
            from last month
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-gray-700">
          <span>
            <span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-primary-500" />
            Wallets
          </span>
          <span>
            <span
              aria-hidden="true"
              className="mr-1 inline-block size-2 rounded-full bg-[var(--paysplit-chart-secondary,var(--color-primary-850))]"
            />
            Beneficiaries
          </span>
        </div>
      </div>
      {periods.length ? (
        <div className="mt-5">
          <div className="relative flex min-h-56 items-end border-b border-border bg-[repeating-linear-gradient(to_top,var(--color-gray-100)_0_1px,transparent_1px_25%)]">
            {periods.map((item, index) => (
              <button
                key={item.label}
                type="button"
                aria-label={`${item.label}: Wallets ${formatMoney(item.wallet)}, Beneficiaries ${formatMoney(item.beneficiary)}`}
                aria-pressed={selected === index}
                onClick={() => setSelected(index)}
                className={`relative flex h-56 min-w-0 flex-1 items-end justify-center gap-[10%] px-[6%] hover:bg-primary-50/70 sm:px-[2%] ${focus} ${index % 2 === 1 ? "max-sm:hidden" : ""}`}
              >
                <span
                  className="paysplit-chart-bar w-full max-w-6 rounded-t bg-primary-500"
                  style={{ height: `${(Math.abs(item.wallet.amountMinor) / max) * 90}%` }}
                />
                <span
                  className="paysplit-chart-bar w-full max-w-6 rounded-t bg-[var(--paysplit-chart-secondary,var(--color-primary-850))]"
                  style={{ height: `${(Math.abs(item.beneficiary.amountMinor) / max) * 90}%` }}
                />
              </button>
            ))}
          </div>
          <div className="flex text-center text-[10px] text-gray-700 sm:text-xs">
            {periods.map((item, index) => (
              <span
                className={`min-w-0 flex-1 py-2 ${index % 2 === 1 ? "max-sm:hidden" : ""}`}
                key={item.label}
              >
                {item.label}
              </span>
            ))}
          </div>
          {period ? (
            <p key={period.label} role="status" className="paysplit-swap text-sm text-gray-700">
              {period.label} · Wallets {formatMoney(period.wallet)} · Beneficiaries{" "}
              {formatMoney(period.beneficiary)}
            </p>
          ) : null}
        </div>
      ) : (
        <EmptyState illustration={null} title="No cash flow yet" />
      )}
    </Panel>
  );
}

export function SalaryPartition({ parts, remaining }: { parts: readonly Partition[]; remaining: Money }) {
  let start = 0;
  const segments = parts.map((part) => {
    const end = start + part.basisPoints / 100;
    const value = `${fills[part.tone]} ${start}% ${end}%`;
    start = end;
    return value;
  });
  const gradient = segments.length
    ? `conic-gradient(${segments.join(",")}, var(--color-gray-100) ${start}% 100%)`
    : "var(--color-gray-100)";
  return (
    <Panel
      title="Salary Partition"
      actions={
        <ActionLink outline href="/split-rules">
          See rules
        </ActionLink>
      }
    >
      <div
        className="mx-auto my-4 grid aspect-square w-full max-w-52 place-items-center rounded-full p-6"
        style={{ background: gradient }}
      >
        <div className="grid size-full place-content-center rounded-full bg-surface px-4 text-center">
          <p className="text-xs text-gray-700">Salary Remaining</p>
          <p className="text-base font-semibold break-all sm:text-lg">{formatMoney(remaining)}</p>
        </div>
      </div>
      <ul className="space-y-2">
        {parts.map((part) => (
          <li key={part.label} className="flex flex-wrap justify-between gap-2 text-sm">
            <span>
              <span
                aria-hidden="true"
                className="mr-2 inline-block size-2 rounded-full"
                style={{ background: fills[part.tone] }}
              />
              {part.label}
            </span>
            <span>{formatMoney(part.money)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export type DashboardData = {
  greeting: string;
  name: string;
  createdAt: string;
  salaryAccount: Account;
  balance: Money;
  allocated: Money;
  walletBalance: Money;
  nextSplitAt: string | null;
  cashFlow: CashPeriod[];
  parts: Partition[];
  remaining: Money;
  transactions: CursorPage<Transaction>;
  wallets: CursorPage<Wallet>;
  onboarding: "verified" | "kyc" | "setup";
  changeBasisPoints: number;
};

type DashboardProps = ScreenState & {
  data: DashboardData;
  onExport: () => void;
  onSignOut: () => void;
  openModal?: "profile" | "notifications" | "signOut" | "onboarding" | null;
};
export function DashboardScreen({ data, onExport, onSignOut, openModal, ...state }: DashboardProps) {
  const member = useMember();
  const gate = useGate();
  const [modal, setModal] = useState(openModal ?? null);
  const latestActivity = data.transactions.data[0];
  return (
    <WebFrame
      active="/dashboard"
      mobile={{
        home: {
          name: data.name,
          date: data.createdAt,
          ...(latestActivity ? { activity: notificationTitle(latestActivity) } : {}),
        },
      }}
      title={`${data.greeting}, ${data.name}!`}
      subtitle={formatDate(data.createdAt)}
      hero={<PaySplitCardArtwork placement="dashboard" cardholderName={data.name} />}
      actions={
        <>
          <ActionLink outline href="/analytics">
            Analytics
          </ActionLink>
          <Button variant="outline" onClick={onExport} {...gate}>
            Export
          </Button>
          <ActionLink gated href="/destinations?action=wallet">
            Create Wallet
          </ActionLink>
        </>
      }
      onProfile={() => setModal("profile")}
      onNotifications={() => setModal("notifications")}
    >
      <ScreenContent {...state} emptyTitle="No dashboard activity yet">
        <div className="grid gap-5">
          {data.onboarding !== "verified" ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-primary-100 bg-primary-50 p-5 max-md:order-2">
              <div className="flex items-center gap-4">
                <Image src="/screens/kyc.png" width={56} height={56} alt="" unoptimized />
                <div>
                  <h2 className="font-semibold">Complete Onboarding</h2>
                  <p className="text-sm text-gray-700">
                    Verify your account to unlock splitting and get a dedicated account number.
                  </p>
                </div>
              </div>
              <Button onClick={() => setModal("onboarding")}>Complete your account setup</Button>
            </div>
          ) : null}
          <DashboardMetrics data={data} onProfile={() => setModal("profile")} />
          <div className="grid gap-4 max-md:order-3 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]">
            <div className="max-md:order-2">
              <CashFlow
                periods={data.cashFlow}
                balance={data.balance}
                changeBasisPoints={data.changeBasisPoints}
              />
              <div className="md:hidden">
                <ActionLink outline href="/analytics">
                  View analytics
                </ActionLink>
              </div>
            </div>
            <div className="max-md:order-1">
              <SalaryPartition parts={data.parts} remaining={data.remaining} />
            </div>
            <div className="max-md:order-3">
              <Ledger transactions={data.transactions} title="Recent Activity & Splits" />
              <div className="mt-2">
                <ActionLink outline href="/transactions">
                  View Full Ledger
                </ActionLink>
              </div>
            </div>
            <Panel title="Wallets" className="max-md:order-4">
              {data.wallets.data.length ? (
                <Details
                  items={data.wallets.data.map((wallet) => ({
                    label: wallet.name,
                    value: formatMoney(wallet.balance),
                  }))}
                />
              ) : (
                <EmptyState
                  title="No wallet yet"
                  action={
                    <ActionLink gated href="/destinations?action=wallet">
                      Create Wallet
                    </ActionLink>
                  }
                />
              )}
            </Panel>
          </div>
        </div>
        <Modal
          open={modal === "profile"}
          onClose={() => setModal(null)}
          title={data.salaryAccount.name}
          mobilePage
          mobileTitle="Account Details"
          width={400}
          icon={<Avatar src={member.avatarUrl} name={member.name} size={64} />}
          actions={
            <>
              <Button variant="outline" onClick={() => setModal("signOut")}>
                Log Out
              </Button>
              <ActionLink href="/settings">View Profile</ActionLink>
            </>
          }
        >
          <Details
            items={[
              {
                label: "Account Number",
                value: data.salaryAccount.status === "pending" ? "Pending" : data.salaryAccount.accountNumber,
              },
              { label: "Account Name", value: data.salaryAccount.name },
              { label: "Bank Name", value: data.salaryAccount.bankName },
            ]}
          />
        </Modal>
        <Modal
          open={modal === "signOut"}
          onClose={() => setModal(null)}
          title="Sign out?"
          width={400}
          actions={
            <>
              <Button variant="outline" onClick={() => setModal(null)}>
                Cancel
              </Button>
              <Button onClick={onSignOut}>Sign out</Button>
            </>
          }
        >
          <p className="text-center text-sm text-gray-700">You can sign back in to view your account.</p>
        </Modal>
        <Modal
          open={modal === "onboarding"}
          onClose={() => setModal(null)}
          title="Complete Account Setup"
          className="paysplit-mobile-account-setup"
          description="Verify your account and complete setup to activate salary splitting."
          actions={
            <div className="hidden md:block">
              {data.onboarding === "verified" ? (
                <Button onClick={() => setModal(null)}>Go to Dashboard</Button>
              ) : (
                <ActionLink href={data.onboarding === "setup" ? "/setup" : "/kyc"}>
                  {data.onboarding === "setup" ? "Continue to Setup Checklist" : "Continue to KYC"}
                </ActionLink>
              )}
            </div>
          }
        >
          <MobileSetupFlow
            stage={data.onboarding}
            completeAction={<Button onClick={() => setModal(null)}>Go to Dashboard</Button>}
          />
          <div className="hidden md:block">
            <Details
              items={[
                { label: "Signup Account", value: "Complete" },
                { label: "Complete KYC", value: data.onboarding === "kyc" ? "Verify identity" : "Complete" },
                {
                  label: "Setup Checklist",
                  value:
                    data.onboarding === "verified" ? "Complete" : "Add salary source and set your first rule",
                },
              ]}
            />
          </div>
        </Modal>
      </ScreenContent>
      <Modal
        open={modal === "notifications"}
        onClose={() => setModal(null)}
        title="Notifications"
        className="paysplit-notifications-dialog"
        mobilePage
        mobileToolbar
      >
        <DashboardNotifications transactions={data.transactions.data} referenceDate={data.createdAt} />
      </Modal>
    </WebFrame>
  );
}

export function AnalyticsScreen({
  data,
  onExport,
  ...state
}: ScreenState & { data: DashboardData; onExport: () => void }) {
  const gate = useGate();
  return (
    <WebFrame
      title="Analytics"
      mobile={{ back: "/dashboard" }}
      actions={
        <Button onClick={onExport} {...gate}>
          Export
        </Button>
      }
    >
      <ScreenContent {...state}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Total Confirmed Inflow" money={data.balance} detail="100% settled" />
          <MetricCard
            label="Total Funds Distributed"
            money={data.allocated}
            detail="Automated across all rules"
          />
          <Panel title="Rule Execution Success">
            <p className="text-2xl font-semibold">
              {data.transactions.data.filter((item) => item.status === "successful").length} settled
            </p>
          </Panel>
          <Panel title="Monthly Target Attainment">
            <p className="text-2xl font-semibold">
              {data.wallets.data.filter((wallet) => wallet.basisPoints >= 10000).length} of{" "}
              {data.wallets.data.length} met
            </p>
          </Panel>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]">
          <CashFlow
            periods={data.cashFlow}
            balance={data.balance}
            changeBasisPoints={data.changeBasisPoints}
          />
          <SalaryPartition parts={data.parts} remaining={data.remaining} />
        </div>
      </ScreenContent>
    </WebFrame>
  );
}
