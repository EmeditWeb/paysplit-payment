"use client";

import {
  Button,
  type CursorPage,
  DataTable,
  EmptyState,
  formatMoney,
  Modal,
  StatusBadge,
  type TableColumn,
} from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { dashboardMoney } from "./dashboard-financials";
import { type Transaction, transactionTones } from "./fixtures";
import { MobileActivityList } from "./mobile-activity-list";
import {
  Details,
  focus,
  formatDate,
  Panel,
  ScreenContent,
  type ScreenState,
  Tabs,
  useGate,
  WebFrame,
} from "./shared";

const types = [
  { key: "all", label: "All" },
  { key: "wallet", label: "Wallet" },
  { key: "beneficiary", label: "Beneficiary" },
] as const;
export type LedgerFilter = (typeof types)[number]["key"];
const transactionTime = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  hour: "numeric",
  minute: "2-digit",
});
const columns: TableColumn<Transaction>[] = [
  {
    key: "destination",
    label: "Destination",
    primary: true,
    render: ({ destination, destinationType }) => (
      <span className="flex min-w-0 items-center gap-2">
        <Image
          src={
            destinationType === "salary"
              ? "/app-design/activity-salary.svg"
              : "/app-design/activity-transfer.svg"
          }
          alt=""
          width={18}
          height={18}
          className="shrink-0"
          unoptimized
        />
        <span>{destination}</span>
      </span>
    ),
  },
  {
    key: "category",
    label: "Category",
    render: ({ category }) => <StatusBadge tone="neutral">{category}</StatusBadge>,
  },
  {
    key: "createdAt",
    label: "Date",
    render: ({ createdAt }) => (
      <time dateTime={createdAt}>
        <span className="block">{formatDate(createdAt)}</span>
        <span className="block text-xs text-field-hint">{transactionTime.format(new Date(createdAt))}</span>
      </time>
    ),
  },
  {
    key: "status",
    label: "Status",
    render: ({ status }) => (
      <StatusBadge tone={transactionTones[status]}>
        <span className="capitalize">{status}</span>
      </StatusBadge>
    ),
  },
  {
    key: "amount",
    label: "Amount",
    render: ({ money, destinationType }) => (
      <span
        className={`font-medium tabular-nums ${money.amountMinor < 0 ? "text-danger" : destinationType === "salary" ? "text-success" : "text-primary-700"}`}
      >
        {dashboardMoney(money)}
      </span>
    ),
  },
  {
    key: "reference",
    label: "Reference",
    render: ({ id, reference }) => (
      <Link
        href={`/transactions/${id}`}
        className={`inline-flex min-h-11 items-center text-primary-700 ${focus}`}
      >
        {reference}
        <span aria-hidden="true" className="ml-2 size-1.5 shrink-0 rotate-45 border-t border-r" />
      </Link>
    ),
  },
];
export type LedgerProps = {
  transactions: CursorPage<Transaction>;
  title?: string;
  filter?: LedgerFilter;
  search?: string;
  onSearchChange?: (value: string) => void;
  onFilterChange?: (filter: LedgerFilter) => void;
  onLoadMore?: () => void;
};
function LedgerSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block min-w-0 max-md:w-full">
      <span className="sr-only">Search transactions</span>
      <Image
        className="pointer-events-none absolute top-3.5 left-3"
        src="/foundations/search.svg"
        alt=""
        width={20}
        height={20}
        unoptimized
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        placeholder="Search"
        className={`h-12 max-w-full rounded-sm max-md:w-full border border-border bg-surface pl-10 pr-3 text-sm ${focus}`}
      />
    </label>
  );
}

export function Ledger({
  transactions,
  title = "Transaction & Splits History",
  filter = "all",
  search = "",
  onSearchChange,
  onFilterChange,
  onLoadMore,
  mobileToolbar = false,
  emptyTitle,
}: LedgerProps & { mobileToolbar?: boolean; emptyTitle?: string }) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <Panel
      title={title}
      className={mobileToolbar ? "paysplit-mobile-ledger md:border-border md:bg-surface" : ""}
      actions={
        <div
          className={
            mobileToolbar ? "hidden items-center gap-3 md:flex" : "flex flex-wrap items-center gap-3"
          }
        >
          {onSearchChange ? <LedgerSearch value={search} onChange={onSearchChange} /> : null}
          {onFilterChange ? (
            <Tabs items={types} value={filter} onChange={onFilterChange} label="Transaction type" />
          ) : null}
        </div>
      }
    >
      <div className="md:hidden">
        <MobileActivityList
          rows={transactions.data}
          emptyTitle={emptyTitle}
          onLoadMore={transactions.nextCursor ? onLoadMore : undefined}
        />
      </div>
      <div className="hidden md:block">
        <DataTable
          label={title}
          columns={columns}
          rows={transactions}
          selectedIds={selected}
          onSelectionChange={setSelected}
          {...(onLoadMore ? { onLoadMore } : {})}
          emptyState={
            <EmptyState
              title={emptyTitle ?? "No activity yet"}
              description="Activities will be displayed here."
            />
          }
        />
      </div>
    </Panel>
  );
}

export function TransactionsScreen({
  onExport,
  status,
  message,
  onRetry,
  ...props
}: LedgerProps & ScreenState & { onExport: () => void }) {
  const gate = useGate();
  return (
    <WebFrame
      active="/transactions"
      title="Transactions"
      mobile={{
        title: "History",
        toolbar: (
          <div className="grid gap-2">
            {props.onSearchChange ? (
              <LedgerSearch value={props.search ?? ""} onChange={props.onSearchChange} />
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {props.onFilterChange ? (
                <Tabs
                  items={types}
                  value={props.filter ?? "all"}
                  onChange={props.onFilterChange}
                  label="Transaction type"
                />
              ) : null}
              <Button size="sm" onClick={onExport} {...gate}>
                Export
              </Button>
            </div>
          </div>
        ),
      }}
      actions={
        <Button onClick={onExport} {...gate}>
          Export Statement CSV
        </Button>
      }
    >
      <ScreenContent
        {...(status ? { status } : {})}
        {...(message ? { message } : {})}
        {...(onRetry ? { onRetry } : {})}
        emptyTitle="No transactions yet"
      >
        <Ledger {...props} mobileToolbar />
      </ScreenContent>
    </WebFrame>
  );
}

export function ReceiptScreen({
  transactions,
  transaction,
  open,
  onClose,
  onExport,
  ...state
}: ScreenState & {
  transactions: CursorPage<Transaction>;
  transaction: Transaction;
  open: boolean;
  onClose: () => void;
  onExport: () => void;
}) {
  const gate = useGate();
  return (
    <WebFrame
      active="/transactions"
      title="Transactions"
      actions={
        <Button onClick={onExport} {...gate}>
          Export Statement CSV
        </Button>
      }
    >
      <ScreenContent {...state}>
        <Ledger transactions={transactions} title="Transaction & Splits History" />
        <Modal
          open={open}
          onClose={onClose}
          title="Transaction Details"
          desktopPlacement="top-right"
          className="paysplit-receipt-sheet"
          mobilePage
          mobileTitle="Details"
          mobileToolbar
          width={480}
          actions={
            <Button
              className="w-full md:w-auto md:border md:border-border md:bg-surface md:text-charcoal"
              onClick={onExport}
              {...gate}
            >
              Export
            </Button>
          }
        >
          <div className="mb-5 rounded-sm bg-primary-50 p-5 text-center md:grid md:gap-1 md:bg-linear-to-b md:from-primary-50 md:to-surface md:py-6">
            <p className="text-3xl font-semibold md:order-2">
              <span className="md:hidden">{formatMoney(transaction.money)}</span>
              <span className="hidden md:inline">{dashboardMoney(transaction.money)}</span>
            </p>
            <p className="mt-1 text-sm text-gray-700 md:mt-0">Total Disbursed Amount</p>
            <span className="hidden justify-self-center md:order-3 md:block">
              <StatusBadge tone={transactionTones[transaction.status]}>{transaction.status}</StatusBadge>
            </span>
          </div>
          <Details
            items={[
              { label: "Recipient / Destination", value: transaction.destination },
              {
                label: "Destination Type",
                value: <span className="capitalize">{transaction.destinationType}</span>,
              },
              {
                label: "Timestamp",
                value: `${formatDate(transaction.createdAt)} · ${transactionTime.format(new Date(transaction.createdAt))}`,
              },
              { label: "Settlement Reference", value: transaction.reference },
              ...(transaction.reason ? [{ label: "What happened", value: transaction.reason }] : []),
              {
                label: "Status",
                value: (
                  <StatusBadge tone={transactionTones[transaction.status]}>{transaction.status}</StatusBadge>
                ),
              },
            ]}
          />
        </Modal>
      </ScreenContent>
    </WebFrame>
  );
}
