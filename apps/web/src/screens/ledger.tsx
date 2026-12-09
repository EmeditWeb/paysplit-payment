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
const columns: TableColumn<Transaction>[] = [
  {
    key: "reference",
    label: "Reference",
    render: ({ id, reference }) => (
      <Link
        href={`/transactions/${id}`}
        className={`inline-flex min-h-11 items-center text-primary-700 ${focus}`}
      >
        {reference}
      </Link>
    ),
  },
  { key: "destination", label: "Destination", render: ({ destination }) => destination },
  {
    key: "category",
    label: "Category",
    render: ({ category }) => <StatusBadge tone="neutral">{category}</StatusBadge>,
  },
  {
    key: "createdAt",
    label: "Date",
    render: ({ createdAt }) => <time dateTime={createdAt}>{formatDate(createdAt)}</time>,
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
    render: ({ money }) => <span className="font-medium tabular-nums">{formatMoney(money)}</span>,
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
export function Ledger({
  transactions,
  title = "Transaction & Splits History",
  filter = "all",
  search = "",
  onSearchChange,
  onFilterChange,
  onLoadMore,
}: LedgerProps) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <Panel
      title={title}
      actions={
        <>
          {onSearchChange ? (
            <label className="relative min-w-0 max-md:w-full">
              <span className="sr-only">Search transactions</span>
              <Image
                className="pointer-events-none absolute top-3 left-3"
                src="/foundations/search.svg"
                alt=""
                width={20}
                height={20}
                unoptimized
              />
              <input
                type="search"
                value={search}
                onChange={(event) => onSearchChange(event.currentTarget.value)}
                placeholder="Search"
                className={`h-11 max-w-full rounded-sm max-md:w-full border border-border bg-surface pl-10 pr-3 text-sm ${focus}`}
              />
            </label>
          ) : null}
          {onFilterChange ? (
            <Tabs items={types} value={filter} onChange={onFilterChange} label="Transaction type" />
          ) : null}
        </>
      }
    >
      <div className="md:hidden">
        <MobileActivityList
          rows={transactions.data}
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
          emptyState={<EmptyState title="No activity yet" description="Activities will be displayed here." />}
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
        actions: (
          <Button size="sm" onClick={onExport} {...gate}>
            Export
          </Button>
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
        <Ledger {...props} />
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
        <Ledger transactions={transactions} title="Recent Activity & Splits" />
        <Modal
          open={open}
          onClose={onClose}
          title="Transaction receipt"
          mobilePage
          mobileTitle="Details"
          width={480}
          actions={
            <Button className="w-full" onClick={onExport} {...gate}>
              Export
            </Button>
          }
        >
          <div className="mb-5 rounded-sm bg-primary-50 p-5 text-center">
            <p className="text-3xl font-semibold">{formatMoney(transaction.money)}</p>
            <p className="mt-1 text-sm text-gray-700">Total Disbursed Amount</p>
          </div>
          <Details
            items={[
              { label: "Recipient / Destination", value: transaction.destination },
              {
                label: "Destination Type",
                value: <span className="capitalize">{transaction.destinationType}</span>,
              },
              { label: "Timestamp", value: formatDate(transaction.createdAt) },
              { label: "Settlement Reference", value: transaction.reference },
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
