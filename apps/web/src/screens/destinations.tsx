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
} from "@paysplit/ui";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import type { Beneficiary, SplitRule, Transaction, Wallet } from "./fixtures";
import { DestinationForm } from "./forms";
import { Ledger } from "./ledger";
import { MobileActionSuccess } from "./mobile-action-success";
import { MobilePager } from "./mobile-app-frame";
import { MobileDestinationActivity } from "./mobile-destination-activity";
import {
  ActionLink,
  Details,
  type FormContract,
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
          <h3 className="break-words text-lg font-semibold">{wallet.name}</h3>
          <StatusBadge tone="neutral">{wallet.category}</StatusBadge>
        </div>
        <p className="mt-5 break-words text-2xl font-semibold sm:text-3xl">{formatMoney(wallet.balance)}</p>
        <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm text-gray-700">
          <span>Target: {formatMoney(wallet.target)}</span>
          <span>{formatPercent(wallet.basisPoints)}</span>
        </div>
        <progress
          className="my-3 h-2 w-full accent-primary-600"
          aria-label={`${wallet.name} goal progress`}
          max={10000}
          value={Math.max(0, Math.min(wallet.basisPoints, 10000))}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ActionLink outline href={`/destinations/wallets/${wallet.id}`}>
            View wallet
          </ActionLink>
          <p className="text-xs text-gray-700">Created: {formatDate(wallet.createdAt)}</p>
        </div>
      </article>
    ),
  }));
  return (
    <>
      <MobilePager slides={slides} label="Wallets" />
      <div className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-3">
        {slides.map(({ content }) => content)}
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
  { key: "date", label: "Next split", render: ({ nextSplitAt }) => formatDate(nextSplitAt) },
  {
    key: "status",
    label: "Status",
    render: ({ active }) => (
      <StatusBadge tone={active ? "success" : "neutral"}>{active ? "Active" : "Paused"}</StatusBadge>
    ),
  },
];

type DestinationsProps = ScreenState &
  FormContract & {
    tab: DestinationTab;
    wallets: CursorPage<Wallet>;
    beneficiaries: CursorPage<Beneficiary>;
    transactions: CursorPage<Transaction>;
    dialog: DestinationDialog;
    onTabChange: (tab: DestinationTab) => void;
    onOpen: (dialog: DestinationDialog) => void;
    onCreateRule: () => void;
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
  ...state
}: DestinationsProps) {
  const gate = useGate();
  return (
    <WebFrame
      active="/destinations"
      title="Destinations"
      mobile={{
        title: "Destination",
        actions: (
          <Button size="sm" onClick={() => onOpen(tab === "wallets" ? "wallet" : "beneficiary")} {...gate}>
            {tab === "wallets" ? "Create Wallet" : "Add Beneficiary"}
          </Button>
        ),
      }}
      actions={
        <Button onClick={() => onOpen(tab === "wallets" ? "wallet" : "beneficiary")} {...gate}>
          {tab === "wallets" ? "Create Wallet" : "Add beneficiary"}
        </Button>
      }
    >
      <div className="mb-5 hidden md:block">
        <Tabs items={tabs} value={tab} onChange={onTabChange} label="Destinations" />
      </div>
      <div className="mb-4 flex justify-center md:hidden">
        <Tabs
          items={[
            { key: "wallets", label: "Wallet" },
            { key: "beneficiaries", label: "Beneficiary" },
          ]}
          value={tab}
          onChange={onTabChange}
          label="Destinations"
        />
      </div>
      <ScreenContent
        {...state}
        mobileSuccess={
          <MobileActionSuccess
            title={tab === "wallets" ? "Wallet Created Successfully" : "Beneficiary Added"}
            description={
              tab === "wallets" ? "Your wallet is ready to use." : "Your beneficiary is ready to use."
            }
          />
        }
      >
        <div key={tab} className="paysplit-swap min-w-0">
          {tab === "wallets" ? (
            <div className="grid gap-5">
              {wallets.data.length ? (
                <WalletCards wallets={wallets.data} />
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
                  <ul className="divide-y divide-border">
                    {beneficiaries.data.map((beneficiary) => (
                      <li key={beneficiary.id}>
                        <Link
                          href={`/destinations/beneficiaries/${beneficiary.id}`}
                          className={`flex min-h-[64px] items-center justify-between gap-2 rounded-sm px-1 py-2 ${focus}`}
                        >
                          <div className="min-w-0">
                            <p className="break-words font-semibold">{beneficiary.name}</p>
                            <p className="text-sm text-gray-700">{beneficiary.bankName}</p>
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
          headerImageSrc="/screens/modal-header.jpg"
          title={dialog === "wallet" ? "Create New Wallet" : "Add Recipient / Beneficiary"}
        >
          <DestinationForm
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
  FormContract & {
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
          <MetricCard label="Total Allocated" money={wallet.balance} detail="Cumulative salary split" />
          <MetricCard
            label="Total Moved back"
            money={{ amountMinor: 0, currency: "NGN" }}
            detail="Transferred to main salary"
          />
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
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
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
            <Ledger transactions={transactions} title="Wallet Transaction History" />
          </div>
          <LinkedRule rule={linkedRule} />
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
