"use client";

import type { NotificationView } from "@paysplit/contracts";
import {
  Avatar,
  Button,
  type CursorPage,
  EmptyState,
  MetricCard,
  Modal,
  type Money,
  WalletSymbol,
} from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { CashFlow, dashboardMoney, hasCashFlow, SalaryPartition } from "./dashboard-financials";
import { DashboardNotifications } from "./dashboard-notifications";
import type { Account, CashPeriod, Transaction, Wallet } from "./fixtures";
import { Ledger } from "./ledger";
import { DashboardMetrics } from "./mobile-dashboard-metrics";
import { MobileSetupFlow } from "./mobile-setup-flow";
import { PaySplitCardArtwork } from "./paysplit-card-art";
import {
  ActionLink,
  Details,
  formatDate,
  Panel,
  ScreenContent,
  type ScreenState,
  useGate,
  useMember,
  WebFrame,
} from "./shared";

export type Partition = { label: string; money: Money; basisPoints: number; tone: "blue" | "green" | "gray" };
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
  /** True until a salary has been split: the parts are then a plan. */
  partsPlanned?: boolean;
  remaining: Money;
  transactions: CursorPage<Transaction>;
  wallets: CursorPage<Wallet>;
  onboarding: "verified" | "kyc" | "setup";
  changeBasisPoints: number;
  /** Everything that ever came in, and everything rules have sent on. */
  received: Money;
  distributed: Money;
  notifications: readonly NotificationView[];
};

type DashboardProps = ScreenState & {
  data: DashboardData;
  onExport: () => void;
  onSignOut: () => void;
  /** Both throw when it could not be saved, and the screen puts the unread mark back. */
  onReadNotification?: (id: string) => Promise<void>;
  /** Given the newest notification on the screen. */
  onReadAllNotifications?: (upTo: string) => Promise<void>;
  /** Shown under the account number: in test mode, a way to pay it a test salary. */
  accountAction?: (close: () => void) => ReactNode;
  openModal?: "profile" | "notifications" | "signOut" | "onboarding" | null;
};
export function DashboardScreen({
  data,
  onExport,
  onSignOut,
  onReadNotification,
  onReadAllNotifications,
  accountAction,
  openModal,
  ...state
}: DashboardProps) {
  const member = useMember();
  const gate = useGate();
  const [modal, setModal] = useState(openModal ?? null);
  // Marked here first, so the bell changes at once.
  const [justRead, setJustRead] = useState<ReadonlySet<string>>(new Set());
  const notifications = data.notifications.map((n) => (justRead.has(n.id) ? { ...n, read: true } : n));
  const unread = notifications.filter((n) => !n.read).map((n) => n.id);
  function markRead(ids: string[], save: Promise<void> | undefined) {
    setJustRead((now) => new Set([...now, ...ids]));
    save?.catch(() => setJustRead((now) => new Set([...now].filter((id) => !ids.includes(id)))));
  }
  return (
    <WebFrame
      active="/dashboard"
      mobile={{
        home: {
          name: data.name,
          date: data.createdAt,
        },
      }}
      title={`${data.greeting}, ${data.name}!`}
      subtitle={formatDate(data.createdAt)}
      hero={<PaySplitCardArtwork placement="dashboard" cardholderName={data.name} />}
      actions={
        <>
          <Link
            href="/analytics"
            className="min-h-11 content-center rounded-lg px-3 text-sm text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-primary-400"
          >
            Analytics
          </Link>
          <Button
            variant="outline"
            className="border-white/30 bg-transparent text-white hover:bg-white/10"
            onClick={onExport}
            {...gate}
          >
            Export
          </Button>
          <ActionLink href="/destinations?action=wallet">Create Wallet</ActionLink>
        </>
      }
      onProfile={() => setModal("profile")}
      onNotifications={() => setModal("notifications")}
      unread={unread.length}
    >
      <ScreenContent {...state} emptyTitle="No dashboard activity yet">
        <div className="grid gap-4 md:gap-5">
          {data.onboarding !== "verified" ? (
            <>
              <button
                type="button"
                onClick={() => setModal("onboarding")}
                className="order-2 flex min-h-12 w-full items-center gap-3 rounded-[16px] border border-primary-100 bg-primary-50 px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-primary-600 md:hidden"
              >
                <Image src="/screens/kyc.png" width={24} height={30} alt="" unoptimized />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-primary-700">Complete Onboarding</span>
                  <span className="mt-1 block text-xs leading-tight">
                    Verify your account to unlock splitting and get a dedicated account number
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="mr-1 size-2 shrink-0 rotate-45 border-t border-r text-primary-600"
                />
              </button>
              <div className="hidden min-h-[132px] flex-wrap items-center justify-between gap-4 rounded-[20px] border border-primary-100 bg-linear-to-r from-surface to-primary-50 px-7 py-4 md:flex">
                <div className="flex items-center gap-4">
                  <Image src="/screens/kyc.png" width={56} height={56} alt="" unoptimized />
                  <div>
                    <h2 className="font-semibold">Complete Onboarding</h2>
                    <p className="text-sm text-gray-700">
                      Verify your account to unlock splitting and get a dedicated account number.
                    </p>
                  </div>
                </div>
                <Button onClick={() => setModal("onboarding")}>Complete Onboarding</Button>
              </div>
            </>
          ) : null}
          <DashboardMetrics data={data} onProfile={() => setModal("profile")} />
          <div className="grid gap-4 max-md:order-3 md:mt-4 lg:grid-cols-[minmax(0,2.22fr)_minmax(0,1fr)] lg:gap-y-8">
            <div className="max-md:order-2 md:grid">
              <CashFlow
                periods={data.cashFlow}
                balance={data.balance}
                changeBasisPoints={data.changeBasisPoints}
              />
              {hasCashFlow(data.cashFlow) ? (
                <div className="md:hidden">
                  <ActionLink outline href="/analytics">
                    View analytics
                  </ActionLink>
                </div>
              ) : null}
            </div>
            <div className="max-md:order-1 md:grid">
              <SalaryPartition parts={data.parts} remaining={data.remaining} planned={data.partsPlanned} />
            </div>
            <div className="max-md:order-3">
              <Ledger
                transactions={{ data: data.transactions.data.slice(0, 3), nextCursor: null }}
                title="Recent Activity & Splits"
                emptyTitle="No activity yet"
              />
              <div className="mt-2">
                <ActionLink outline href="/transactions">
                  View Full Ledger
                </ActionLink>
              </div>
            </div>
            <Panel
              title="Wallets"
              className="max-md:order-4"
              actions={
                data.wallets.data.length ? (
                  <Link
                    href="/destinations"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded text-primary-700 hover:bg-primary-50 focus-visible:outline-2 focus-visible:outline-primary-600"
                    aria-label="View all wallets"
                  >
                    <span aria-hidden="true" className="size-2 rotate-45 border-t border-r" />
                  </Link>
                ) : null
              }
            >
              {data.wallets.data.length ? (
                <>
                  <ul className="grid gap-2">
                    {data.wallets.data.map((wallet) => (
                      <li key={wallet.id}>
                        <Link
                          href={`/destinations/wallets/${wallet.id}`}
                          className={`flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-primary-600 ${wallet.tone === "purple" ? "bg-violet-50" : wallet.tone === "green" ? "bg-success-bg" : "bg-primary-50"}`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className={`grid size-8 shrink-0 place-items-center rounded-md text-white ${wallet.tone === "purple" ? "bg-violet-600" : wallet.tone === "green" ? "bg-success" : "bg-primary-600"}`}
                            >
                              <WalletSymbol category={wallet.category} />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm font-medium [overflow-wrap:anywhere]">
                                {wallet.name}
                              </span>
                              <span className="block text-xs text-field-hint">{wallet.category}</span>
                            </span>
                          </span>
                          <span className="text-sm font-semibold tabular-nums">
                            {dashboardMoney(wallet.balance)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex justify-end">
                    <ActionLink outline href="/destinations?action=wallet">
                      Create Wallet
                    </ActionLink>
                  </div>
                </>
              ) : (
                <EmptyState
                  title="No wallet created"
                  action={<ActionLink href="/destinations?action=wallet">Create Wallet</ActionLink>}
                />
              )}
            </Panel>
          </div>
        </div>
        <Modal
          open={modal === "profile"}
          onClose={() => setModal(null)}
          title={data.salaryAccount.name || member.name}
          desktopPlacement="top-right"
          className="paysplit-dashboard-profile-sheet"
          mobilePage
          mobileTitle="Account Details"
          width={400}
          icon={<Avatar src={member.avatarUrl} name={member.name} size={44} />}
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
          {accountAction?.(() => setModal(null))}
        </Modal>
        <Modal
          open={modal === "signOut"}
          onClose={() => setModal(null)}
          title="Sign out of PaySplit"
          desktopPlacement="top-right"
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
          desktopPlacement="top-right"
          width={420}
          className="paysplit-mobile-account-setup"
          description="Verify your account and complete setup to activate salary splitting."
          actions={
            <div className="hidden gap-2 md:flex">
              {data.onboarding === "verified" ? (
                <Button onClick={() => setModal(null)}>Go to Dashboard</Button>
              ) : (
                <>
                  {data.onboarding === "kyc" ? (
                    <ActionLink outline href="/setup">
                      Set up your split first
                    </ActionLink>
                  ) : null}
                  <ActionLink href={data.onboarding === "setup" ? "/setup" : "/kyc"}>
                    {data.onboarding === "setup" ? "Continue to Setup Checklist" : "Continue to KYC"}
                  </ActionLink>
                </>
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
                { label: "Signup Account", value: <span className="text-success">Complete</span> },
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
        <DashboardNotifications
          notifications={notifications}
          referenceDate={data.createdAt}
          onRead={(id) => markRead([id], onReadNotification?.(id))}
          onReadAll={() => {
            const newest = notifications[0];
            if (newest) markRead(unread, onReadAllNotifications?.(newest.id));
          }}
        />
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
          <MetricCard label="Total Confirmed Inflow" money={data.received} detail="100% settled" />
          <MetricCard
            label="Total Funds Distributed"
            money={data.distributed}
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
        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,2.22fr)_minmax(0,1fr)]">
          <CashFlow
            periods={data.cashFlow}
            balance={data.balance}
            changeBasisPoints={data.changeBasisPoints}
          />
          <SalaryPartition parts={data.parts} remaining={data.remaining} planned={data.partsPlanned} />
        </div>
      </ScreenContent>
    </WebFrame>
  );
}
