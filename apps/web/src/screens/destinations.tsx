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
import { type CSSProperties, type ReactNode, useState } from "react";
import { dashboardMoney } from "./dashboard-financials";
import type { Beneficiary, SplitRule, Transaction, Wallet } from "./fixtures";
import { type BankOptions, DestinationForm } from "./forms";
import { Ledger } from "./ledger";
import { MobileActionSuccess } from "./mobile-action-success";
import { MobilePager } from "./mobile-app-frame";
import { MobileDestinationActivity } from "./mobile-destination-activity";
import { ProductGuide } from "./product-guide";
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
  WebFrame,
} from "./shared";

const tabs = [
  { key: "wallets", label: "Wallets", guideAnchor: "wallet-tab" },
  { key: "beneficiaries", label: "Beneficiaries", guideAnchor: "beneficiary-tab" },
] as const;
export type DestinationTab = (typeof tabs)[number]["key"];
export type DestinationDialog = "wallet" | "beneficiary" | "edit" | "move" | null;
const tones = { blue: "bg-primary-50", green: "bg-success-bg", purple: "bg-violet-50" };
const walletColors = {
  blue: { surface: "from-primary-50", icon: "bg-primary-600" },
  green: { surface: "from-success-bg", icon: "bg-[#0b951a]" },
  purple: { surface: "from-violet-50", icon: "bg-[#8732ee]" },
  emergency: { surface: "from-danger-bg", icon: "bg-[#ff491e]" },
};

function walletAppearance(wallet: Wallet) {
  const category = wallet.category.toLowerCase();
  if (category === "emergency") return walletColors.emergency;
  if (category === "vacation") return walletColors.green;
  if (category === "investment") return walletColors.purple;
  return walletColors[wallet.tone];
}

/**
 * Draws a wallet's balance in the space left beside its one-line name: 28px when it fits, smaller as the figure grows,
 * so even ₦1,000,000,000 stays on the top row. 100cqi is the width of that space; a digit is about 0.6em wide.
 */
function balanceFit(text: string) {
  return { fontSize: `min(28px, calc(100cqi / ${(text.length * 0.6).toFixed(1)}))` };
}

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
      <div className="hidden gap-5 md:grid md:grid-cols-2 xl:grid-cols-3">
        {wallets.map((wallet) => {
          const appearance = walletAppearance(wallet);
          const progress = Math.max(0, Math.min(wallet.basisPoints, 10000));
          const targetSet = wallet.target.amountMinor > 0;
          return (
            <article
              key={wallet.id}
              className={`grid min-w-0 content-start rounded-[20px] bg-linear-to-b to-surface p-5 xl:p-[30px] ${appearance.surface}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex shrink-0 items-center gap-2.5">
                  <span
                    className={`grid size-[52px] shrink-0 place-items-center rounded-lg text-white [&>svg]:size-8 ${appearance.icon}`}
                  >
                    <WalletSymbol category={wallet.category} />
                  </span>
                  <div>
                    <h3 className="text-sm font-medium whitespace-nowrap">{wallet.name}</h3>
                    <p className="text-xs text-field-hint">{wallet.category}</p>
                  </div>
                </div>
                <div className="@container min-w-0 flex-1 text-right">
                  <p
                    className="whitespace-nowrap leading-tight tabular-nums"
                    style={balanceFit(dashboardMoney(wallet.balance))}
                  >
                    {dashboardMoney(wallet.balance)}
                  </p>
                </div>
              </div>
              <div className="mt-8 min-h-[52px]">
                <div className="mb-2 flex flex-wrap justify-between gap-2 text-xs text-field-hint">
                  <span>{targetSet ? `Target: ${dashboardMoney(wallet.target)}` : "No target set"}</span>
                  {targetSet ? (
                    <strong className="font-medium text-charcoal">{formatPercent(wallet.basisPoints)}</strong>
                  ) : null}
                </div>
                {targetSet ? (
                  <div
                    className="paysplit-wallet-goal"
                    style={{ "--wallet-progress": `${progress / 100}%` } as CSSProperties}
                  >
                    <progress
                      className="sr-only"
                      aria-label={`${wallet.name} goal progress`}
                      max={10000}
                      value={progress}
                    />
                    <span aria-hidden="true" />
                  </div>
                ) : null}
              </div>
              <div className="mt-8 flex min-w-0 flex-wrap items-center justify-between gap-x-2 border-t border-dashed border-border pt-3">
                <p className="text-sm text-field-hint">Created: {formatDate(wallet.createdAt)}</p>
                <Link
                  href={`/destinations/wallets/${wallet.id}`}
                  className={`inline-flex min-h-10 items-center gap-1.5 px-1 text-xs font-medium hover:underline ${focus}`}
                >
                  View wallet <span aria-hidden="true">→</span>
                </Link>
              </div>
            </article>
          );
        })}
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
    onLoadMoreActivity?: () => void;
    loadingActivity?: boolean;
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
  onLoadMoreActivity,
  loadingActivity,
  onSubmit,
  errors,
  submitting,
  banks,
  testAccount,
  ...state
}: DestinationsProps) {
  return (
    <WebFrame active="/destinations" title="Destinations" mobile={{ title: "Destination", actions: null }}>
      <fieldset
        className="mx-auto mb-5 grid w-full max-w-[252px] grid-cols-[1fr_1.22fr] gap-1 rounded-full border border-border bg-surface p-1 md:hidden"
        aria-label="Destinations"
      >
        {tabs.map(({ key, guideAnchor }) => (
          <button
            key={key}
            type="button"
            onClick={() => onTabChange(key)}
            data-guide-anchor={guideAnchor}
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
        <div className="min-w-0 md:-mx-4 md:rounded-[32px] md:border md:border-border md:bg-surface md:p-[15px]">
          <ProductGuide name="destinations" />
          <div className="mb-4 hidden items-center justify-between gap-3 px-4 md:flex [&_fieldset]:rounded-xl [&_fieldset]:border-0 [&_fieldset_button]:min-h-9">
            <Tabs
              items={[tabs[0], { ...tabs[1], label: "Beneficiary" }]}
              value={tab}
              onChange={onTabChange}
              label="Destinations"
            />
            <Button
              size="sm"
              data-guide-anchor="add-destination"
              className="h-[38px]! text-sm font-normal"
              onClick={() => onOpen(tab === "wallets" ? "wallet" : "beneficiary")}
            >
              <span aria-hidden="true" className="mr-2">
                +
              </span>
              {tab === "wallets" ? "Create Wallet" : "Add beneficiary"}
            </Button>
          </div>
          <div key={tab} className="paysplit-swap min-w-0">
            {tab === "wallets" ? (
              <div className="grid gap-5">
                {wallets.data.length ? (
                  <>
                    <WalletCards wallets={wallets.data} />
                    <Button className="md:hidden" onClick={() => onOpen("wallet")}>
                      Create Wallet
                    </Button>
                  </>
                ) : (
                  <Panel title="Wallets">
                    <EmptyState
                      title="No wallet yet"
                      description="Create a wallet to organise your money."
                      action={<Button onClick={() => onOpen("wallet")}>Create Wallet</Button>}
                    />
                  </Panel>
                )}
                <Ledger
                  transactions={transactions}
                  title="All Wallet Activity"
                  walletActivity
                  {...(onLoadMoreActivity ? { onLoadMore: onLoadMoreActivity } : {})}
                  {...(loadingActivity !== undefined ? { loadingMore: loadingActivity } : {})}
                />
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
                  <Button className="mt-3 w-full" onClick={() => onOpen("beneficiary")}>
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
          <Button variant="outline" onClick={() => onOpen("edit")}>
            Edit {wallet ? "Wallet" : "Beneficiary"}
          </Button>
          {wallet ? <Button onClick={() => onOpen("move")}>Move</Button> : null}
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
