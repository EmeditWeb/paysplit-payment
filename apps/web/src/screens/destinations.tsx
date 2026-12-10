"use client";

import {
  Button,
  type CursorPage,
  DataTable,
  EmptyState,
  formatMoney,
  formatPercent,
  MetricCard,
  Modal,
  StatusBadge,
  type TableColumn,
  WalletSymbol,
} from "@paysplit/ui";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { dashboardMoney } from "./dashboard-financials";
import type { Beneficiary, SplitRule, Transaction, Wallet } from "./fixtures";
import { type BankOptions, DestinationForm } from "./forms";
import { Ledger } from "./ledger";
import { MobileActionSuccess } from "./mobile-action-success";
import { MobilePager } from "./mobile-app-frame";
import { MobileDestinationActivity } from "./mobile-destination-activity";
import {
  ActionLink,
  Details,
  type FormContract,
  type FormValues,
  focus,
  formatDate,
  Panel,
  ScreenContent,
  ScreenForm,
  type ScreenState,
  Tabs,
  useGate,
  WebFrame,
} from "./shared";

const tabs = [
  { key: "wallets", label: "Wallets" },
  { key: "beneficiaries", label: "Beneficiaries" },
] as const;
export type DestinationTab = (typeof tabs)[number]["key"];
export type DestinationDialog = "wallet" | "beneficiary" | "edit" | "move" | null;
const tones = { blue: "bg-primary-50", green: "bg-success-bg", purple: "bg-violet-50" };
const walletColors = {
  blue: { surface: "from-primary-50", icon: "bg-primary-600" },
  green: { surface: "from-success-bg", icon: "bg-success" },
  purple: { surface: "from-violet-600/15", icon: "bg-violet-600" },
};

export function WalletCards({ wallets }: { wallets: readonly Wallet[] }) {
  const slides = wallets.map((wallet) => ({
    key: wallet.id,
    label: wallet.name,
    content: (
      <article
        key={wallet.id}
        className={`min-w-0 rounded-[20px] border border-border p-5 sm:p-7 ${tones[wallet.tone]}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">{wallet.name}</h3>
          <StatusBadge tone="neutral">{wallet.category}</StatusBadge>
        </div>
        <p className="mt-5 break-words text-2xl font-semibold sm:text-3xl">{formatMoney(wallet.balance)}</p>
        <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm text-gray-700">
          <span>
            {wallet.target.amountMinor > 0 ? `Target: ${formatMoney(wallet.target)}` : "No target set"}
          </span>
          {wallet.target.amountMinor > 0 ? <span>{formatPercent(wallet.basisPoints)}</span> : null}
        </div>
        {wallet.target.amountMinor > 0 ? (
          <progress
            className="my-3 h-2 w-full accent-primary-600"
            aria-label={`${wallet.name} goal progress`}
            max={10000}
            value={Math.max(0, Math.min(wallet.basisPoints, 10000))}
          />
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ActionLink outline href={`/destinations/wallets/${wallet.id}`}>
            View wallet
          </ActionLink>
          <p className="text-xs text-gray-700 max-md:order-first">Created: {formatDate(wallet.createdAt)}</p>
        </div>
      </article>
    ),
  }));
  return (
    <>
      <MobilePager slides={slides} label="Wallets" />
      <div className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-3">
        {wallets.map((wallet) => (
          <article
            key={wallet.id}
            className={`flex min-h-[270px] min-w-0 flex-col gap-5 rounded-[20px] bg-linear-to-b to-surface bg-surface p-5 ${walletColors[wallet.tone].surface}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-lg text-white ${walletColors[wallet.tone].icon}`}
                >
                  <WalletSymbol category={wallet.category} />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">{wallet.name}</h3>
                  <p className="text-xs text-field-hint">{wallet.category}</p>
                </div>
              </div>
              <p className="text-xl font-semibold tabular-nums [overflow-wrap:anywhere]">
                {dashboardMoney(wallet.balance)}
              </p>
            </div>
            <div>
              <div className="flex flex-wrap justify-between gap-2 text-xs text-field-hint">
                <span>
                  {wallet.target.amountMinor > 0
                    ? `Target: ${dashboardMoney(wallet.target)}`
                    : "No target set"}
                </span>
                {wallet.target.amountMinor > 0 ? <strong>{formatPercent(wallet.basisPoints)}</strong> : null}
              </div>
              {wallet.target.amountMinor > 0 ? (
                <progress
                  className="paysplit-desktop-wallet-progress mt-2 h-4 w-full"
                  aria-label={`${wallet.name} goal progress`}
                  max={10000}
                  value={Math.max(0, Math.min(wallet.basisPoints, 10000))}
                />
              ) : null}
            </div>
            <Link
              href={`/destinations/wallets/${wallet.id}`}
              className={`mt-auto inline-flex min-h-11 items-center gap-2 self-end text-sm font-medium hover:underline ${focus}`}
            >
              View wallet <span aria-hidden="true">→</span>
            </Link>
            <p className="text-right text-xs text-field-hint">Created: {formatDate(wallet.createdAt)}</p>
          </article>
        ))}
      </div>
    </>
  );
}

const beneficiaryColumns: TableColumn<Beneficiary>[] = [
  {
    key: "name",
    label: "Recipient / Entity",
    render: ({ id, name }) => (
      <Link
        href={`/destinations/beneficiaries/${id}`}
        className={`inline-flex min-h-11 items-center text-primary-700 ${focus}`}
      >
        {name}
      </Link>
    ),
  },
  { key: "bank", label: "Bank Name", render: ({ bankName }) => bankName },
  {
    key: "account",
    label: "Account Number",
    render: ({ accountNumber }) => `•••••${accountNumber.slice(-4)}`,
  },
  {
    key: "category",
    label: "Category",
    render: ({ category }) => <StatusBadge tone="neutral">{category}</StatusBadge>,
  },
  {
    key: "date",
    label: "Next split",
    render: ({ nextSplitAt }) => (nextSplitAt ? formatDate(nextSplitAt) : "Not scheduled"),
  },
  {
    key: "status",
    label: "Status",
    render: ({ active }) => (
      <StatusBadge tone={active ? "success" : "neutral"}>{active ? "Active" : "Paused"}</StatusBadge>
    ),
  },
];

type DestinationsProps = ScreenState &
  BankOptions &
  FormContract & {
    tab: DestinationTab;
    wallets: CursorPage<Wallet>;
    beneficiaries: CursorPage<Beneficiary>;
    transactions: CursorPage<Transaction>;
    dialog: DestinationDialog;
    onTabChange: (tab: DestinationTab) => void;
    onOpen: (dialog: DestinationDialog) => void;
    onCreateRule: (values: FormValues) => void;
    onLoadMore?: () => void;
  };
export function DestinationsScreen({
  tab,
  wallets,
  beneficiaries,
  transactions,
  dialog,
  onTabChange,
  onOpen,
  onCreateRule,
  onLoadMore,
  onSubmit,
  errors,
  submitting,
  banks,
  testAccount,
  ...state
}: DestinationsProps) {
  const gate = useGate();
  return (
    <WebFrame
      active="/destinations"
      title="Destinations"
      mobile={{ title: "Destination", actions: null }}
      actions={
        <Button onClick={() => onOpen(tab === "wallets" ? "wallet" : "beneficiary")} {...gate}>
          {tab === "wallets" ? "Create Wallet" : "Add beneficiary"}
        </Button>
      }
    >
      <div className="mb-5 hidden md:block">
        <Tabs items={tabs} value={tab} onChange={onTabChange} label="Destinations" />
      </div>
      <fieldset
        className="mx-auto mb-5 grid w-full max-w-[252px] grid-cols-[1fr_1.22fr] gap-1 rounded-full border border-border bg-surface p-1 md:hidden"
        aria-label="Destinations"
      >
        {tabs.map(({ key }) => (
          <button
            key={key}
            type="button"
            onClick={() => onTabChange(key)}
            aria-pressed={tab === key}
            className={`min-h-12 rounded-full px-2 text-sm font-medium aria-pressed:bg-primary-500 aria-pressed:text-on-primary ${focus}`}
          >
            {key === "wallets" ? "Wallet" : "Beneficiary"}
          </button>
        ))}
      </fieldset>
      <ScreenContent
        {...state}
        mobileSuccess={
          <MobileActionSuccess
            title={tab === "wallets" ? "Wallet Created Successfully" : "Beneficiary Added"}
            description={
              tab === "wallets"
                ? "Your wallet has been created successfully!"
                : "Your beneficiary is ready to use."
            }
          />
        }
      >
        <div key={tab} className="paysplit-swap min-w-0">
          {tab === "wallets" ? (
            <div className="grid gap-5">
              {wallets.data.length ? (
                <>
                  <WalletCards wallets={wallets.data} />
                  <Button className="md:hidden" onClick={() => onOpen("wallet")} {...gate}>
                    Create Wallet
                  </Button>
                </>
              ) : (
                <Panel title="Wallets">
                  <EmptyState
                    title="No wallet yet"
                    description="Create a wallet to organise your money."
                    action={
                      <Button onClick={() => onOpen("wallet")} {...gate}>
                        Create Wallet
                      </Button>
                    }
                  />
                </Panel>
              )}
              <Ledger transactions={transactions} title="All Wallet Activity" />
            </div>
          ) : (
            <Panel title="All Beneficiaries">
              <div className="md:hidden">
                {beneficiaries.data.length ? (
                  <ul className="grid gap-3">
                    {beneficiaries.data.map((beneficiary) => (
                      <li key={beneficiary.id}>
                        <Link
                          href={`/destinations/beneficiaries/${beneficiary.id}`}
                          className={`flex min-h-[64px] items-center justify-between gap-3 rounded-[20px] border border-border bg-surface px-3 py-3 ${focus}`}
                        >
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold">{beneficiary.name}</p>
                            <p className="text-sm text-gray-700 [overflow-wrap:anywhere]">
                              {beneficiary.bankName}
                            </p>
                          </div>
                          <StatusBadge tone={beneficiary.active ? "success" : "neutral"}>
                            {beneficiary.active ? "Active" : "Paused"}
                          </StatusBadge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="No saved beneficiary yet" illustration="beneficiaries" />
                )}
                {beneficiaries.nextCursor && onLoadMore ? (
                  <Button size="sm" variant="outline" onClick={onLoadMore}>
                    Load more
                  </Button>
                ) : null}
                <Button className="mt-3 w-full" onClick={() => onOpen("beneficiary")} {...gate}>
                  Add Beneficiary
                </Button>
              </div>
              <div className="hidden md:block">
                <DataTable
                  label="Beneficiaries"
                  rows={beneficiaries}
                  columns={beneficiaryColumns}
                  {...(onLoadMore ? { onLoadMore } : {})}
                  emptyState={<EmptyState title="No saved beneficiary yet" illustration="beneficiaries" />}
                />
              </div>
            </Panel>
          )}
        </div>
        <Modal
          open={dialog === "wallet" || dialog === "beneficiary"}
          onClose={() => onOpen(null)}
          wide
          className="paysplit-destination-sheet"
          headerImageSrc="/app-design/sheet-header.jpg"
          title={dialog === "wallet" ? "Create New Wallet" : "Add Recipient / Beneficiary"}
          mobileTitle={dialog === "wallet" ? "Create New Wallet" : "Add Beneficiary"}
        >
          <DestinationForm
            key={dialog}
            {...(banks ? { banks } : {})}
            testAccount={testAccount}
            kind={dialog === "wallet" ? "wallet" : "beneficiary"}
            onSubmit={onSubmit}
            submitting={submitting}
            {...(errors ? { errors } : {})}
            onAlternate={onCreateRule}
          />
        </Modal>
      </ScreenContent>
    </WebFrame>
  );
}

type DetailBase = ScreenState &
  BankOptions &
  FormContract & {
    /** Saved values for the edit form. */
    initial?: Record<string, string>;
    transactions: CursorPage<Transaction>;
    linkedRule?: SplitRule;
    dialog: DestinationDialog;
    onOpen: (dialog: DestinationDialog) => void;
  };
function LinkedRule({ rule }: { rule: SplitRule | undefined }) {
  return (
    <Panel
      title="Linked Rule"
      actions={
        <ActionLink outline href="/split-rules">
          Reconfigure Rule
        </ActionLink>
      }
    >
      {rule ? (
        <Details
          items={[
            { label: "Rule name", value: rule.name },
            {
              label: "Allocation Method / Value",
              value:
                "money" in rule.allocation
                  ? formatMoney(rule.allocation.money)
                  : formatPercent(rule.allocation.basisPoints),
            },
            { label: "Last Modified", value: formatDate(rule.createdAt) },
          ]}
        />
      ) : (
        <p className="text-sm text-gray-700">No rule linked yet.</p>
      )}
    </Panel>
  );
}
export function DestinationDetail({
  wallet,
  beneficiary,
  transactions,
  linkedRule,
  dialog,
  onOpen,
  onSubmit,
  submitting,
  errors,
  initial,
  banks,
  testAccount,
  ...state
}: DetailBase & { wallet?: Wallet; beneficiary?: Beneficiary }) {
  const gate = useGate();
  const [activityOpen, setActivityOpen] = useState(false);
  const name = wallet?.name ?? beneficiary?.name ?? "Destination";
  let main: ReactNode = null;
  if (wallet)
    main = (
      <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Available Balance" money={wallet.balance} detail="Available in wallet" />
          {wallet.received ? (
            <MetricCard label="Total Allocated" money={wallet.received} detail="Cumulative salary split" />
          ) : (
            <Panel title="Total Allocated">
              <p className="text-sm text-field-hint">Unavailable</p>
            </Panel>
          )}
          {wallet.movedBack ? (
            <MetricCard
              label="Total Moved Back"
              money={wallet.movedBack}
              detail="Transferred to main salary"
            />
          ) : (
            <Panel title="Total Moved Back">
              <p className="text-sm text-field-hint">Unavailable</p>
            </Panel>
          )}
          <Panel title="Goal Progress Target">
            <p className="font-semibold">{formatMoney(wallet.target)}</p>
            <p className="text-sm text-gray-700">{formatPercent(wallet.basisPoints)}</p>
            <progress
              className="mt-3 w-full accent-primary-600"
              aria-label="Goal progress"
              max={10000}
              value={Math.min(10000, wallet.basisPoints)}
            />
          </Panel>
        </div>
        <div className="grid gap-4">
          <div className="md:order-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="md:hidden"
              onClick={() => setActivityOpen(true)}
            >
              See all activity
            </Button>
            <Ledger transactions={transactions} title="Wallet Transaction History" />
          </div>
          <div className="md:order-1">
            <LinkedRule rule={linkedRule} />
          </div>
        </div>
      </>
    );
  if (beneficiary)
    main = (
      <>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Account Details">
            <Details
              items={[
                { label: "Account Number", value: `••••••${beneficiary.accountNumber.slice(-4)}` },
                { label: "Account Name", value: beneficiary.name },
                { label: "Bank Name", value: beneficiary.bankName },
                { label: "Category", value: beneficiary.category },
                { label: "Narration", value: beneficiary.narrative },
              ]}
            />
          </Panel>
          <LinkedRule rule={linkedRule} />
        </div>
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="md:hidden"
            onClick={() => setActivityOpen(true)}
          >
            See all activity
          </Button>
          <Ledger transactions={transactions} title="Transfer History" />
        </div>
      </>
    );
  return (
    <WebFrame
      active="/destinations"
      title={name}
      mobile={{ back: wallet ? "/destinations" : "/destinations?tab=beneficiaries", hideNavigation: true }}
      subtitle={
        <Link href="/destinations" className={`inline-flex min-h-11 -my-3 items-center ${focus}`}>
          Destinations / {name}
        </Link>
      }
      actions={
        <>
          <Button variant="outline" onClick={() => onOpen("edit")} {...gate}>
            Edit {wallet ? "Wallet" : "Beneficiary"}
          </Button>
          {wallet ? (
            <Button onClick={() => onOpen("move")} {...gate}>
              Move
            </Button>
          ) : null}
        </>
      }
    >
      <ScreenContent {...state}>
        <div className="grid gap-4">{main}</div>
        <MobileDestinationActivity
          transactions={transactions}
          open={activityOpen}
          onClose={() => setActivityOpen(false)}
        />
        <Modal
          open={dialog === "edit" || dialog === "move"}
          onClose={() => onOpen(null)}
          title={dialog === "move" ? "Move money" : "Edit destination"}
        >
          {dialog === "move" ? (
            <ScreenForm
              onSubmit={onSubmit}
              submitting={submitting}
              {...(errors ? { errors } : {})}
              label="Move to Salary Account"
              fields={[{ name: "money", label: "Amount (₦)", format: "money", placeholder: "e.g. 10000" }]}
            />
          ) : (
            <DestinationForm
              initial={initial}
              {...(banks ? { banks } : {})}
              testAccount={testAccount}
              onSubmit={onSubmit}
              submitting={submitting}
              {...(errors ? { errors } : {})}
              kind={wallet ? "wallet" : "beneficiary"}
            />
          )}
        </Modal>
      </ScreenContent>
    </WebFrame>
  );
}
