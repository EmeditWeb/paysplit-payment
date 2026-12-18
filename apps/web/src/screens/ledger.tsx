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
import { ProductGuide } from "./product-guide";
import { focus, formatDate, Panel, ScreenContent, type ScreenState, Tabs, useGate, WebFrame } from "./shared";

const types = [
  { key: "all", label: "All" },
  { key: "wallet", label: "Wallet" },
  { key: "beneficiary", label: "Beneficiary" },
  { key: "transfer", label: "Transfers", guideAnchor: "ledger-transfers" },
] as const;
export type LedgerFilter = (typeof types)[number]["key"];
const transactionTime = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  hour: "numeric",
  minute: "2-digit",
});
const walletTypes = [
  { key: "all", label: "All" },
  { key: "in", label: "Money in" },
  { key: "out", label: "Money out" },
] as const;
type WalletFilter = (typeof walletTypes)[number]["key"];

const columns: TableColumn<Transaction>[] = [
  {
    key: "destination",
    label: "Destination",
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
        {formatDate(createdAt)} | {transactionTime.format(new Date(createdAt))}
      </time>
    ),
  },
  {
    key: "status",
    label: "Status",
    render: ({ status }) => (
      <StatusBadge tone={transactionTones[status]}>
        <span className="capitalize">{status === "successful" ? "Success" : status}</span>
      </StatusBadge>
    ),
  },
  {
    key: "amount",
    label: "Amount",
    render: ({ money, destinationType }) => (
      <span
        className={`font-medium tabular-nums ${destinationType === "wallet" ? "text-primary-700" : money.amountMinor < 0 ? "text-danger" : "text-success"}`}
      >
        {dashboardMoney(money)}
      </span>
    ),
  },
  {
    key: "reference",
    label: "Reference",
    render: ({ reference }) => reference,
  },
];

const transactionAction: TableColumn<Transaction> = {
  key: "action",
  label: "",
  render: ({ id, reference }) => (
    <Link
      href={`/transactions/${id}`}
      scroll={false}
      data-guide-anchor="ledger-receipt"
      aria-label={`View transaction ${reference}`}
      className={`ml-auto grid size-9 place-items-center rounded-lg hover:bg-gray-50 ${focus}`}
    >
      <span aria-hidden="true" className="size-2 rotate-45 border-t border-r" />
    </Link>
  ),
};
const historyColumns = [
  ...columns.filter(({ key }) => key === "reference"),
  ...columns.filter(({ key }) => key !== "reference"),
  transactionAction,
];

export type LedgerProps = {
  transactions: CursorPage<Transaction>;
  title?: string;
  filter?: LedgerFilter;
  search?: string;
  onSearchChange?: (value: string) => void;
  onFilterChange?: (filter: LedgerFilter) => void;
  onLoadMore?: () => void;
  loadingMore?: boolean;
};
function LedgerSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block min-w-0 max-md:w-full">
      <span className="sr-only">Search transactions</span>
      <Image
        className="pointer-events-none absolute top-2.5 left-3"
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
        className={`h-10 w-36 max-w-full rounded-xl border border-border bg-surface pl-10 pr-3 text-sm max-md:w-full ${focus}`}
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
  walletActivity = false,
  loadingMore = false,
  emptyTitle,
  recent = false,
  recentCount,
}: LedgerProps & {
  mobileToolbar?: boolean;
  walletActivity?: boolean;
  emptyTitle?: string;
  recent?: boolean;
  recentCount?: number;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [walletFilter, setWalletFilter] = useState<WalletFilter>("all");
  const [walletSearch, setWalletSearch] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const term = walletSearch.trim().toLowerCase();
  const activity = walletActivity
    ? transactions.data.filter((row) => {
        // Transaction amounts are signed from the salary account's point of view.
        const matchesDirection =
          walletFilter === "all" ||
          (walletFilter === "in" ? row.money.amountMinor < 0 : row.money.amountMinor > 0);
        return (
          matchesDirection &&
          [row.destination, row.category, row.reference].some((value) => value.toLowerCase().includes(term))
        );
      })
    : transactions.data;
  const pageSize = 10;
  const loadedPages = Math.max(1, Math.ceil(activity.length / pageSize));
  const activePage = Math.min(loadedPages - 1, pageIndex);
  const desktopRows = recent ? activity : activity.slice(activePage * pageSize, (activePage + 1) * pageSize);
  const availablePages = Array.from({ length: loadedPages }, (_, index) => index);
  const visiblePages = availablePages.filter(
    (index) => index === 0 || index === loadedPages - 1 || Math.abs(index - activePage) <= 2,
  );
  const canLoadMore = Boolean(transactions.nextCursor && onLoadMore);
  const pageButton = `grid size-8 shrink-0 place-items-center rounded-full text-xs hover:bg-gray-100 ${focus}`;

  const fullLedger = recent ? (
    <Link
      href="/transactions"
      className={`ml-auto flex min-h-11 items-center gap-2 px-2 text-sm text-primary-700 ${focus}`}
    >
      View Full Ledger <span aria-hidden="true" className="size-2 rotate-45 border-t border-r" />
    </Link>
  ) : null;
  const recentColumns = columns
    .map((column): TableColumn<Transaction> => {
      if (column.key === "destination") return { ...column, label: "Destination / Rule" };
      if (column.key === "createdAt") return { ...column, render: ({ createdAt }) => formatDate(createdAt) };
      if (column.key === "amount")
        return {
          ...column,
          render: (row) => (
            <div className="grid w-full max-w-36 grid-cols-[minmax(0,1fr)_2.25rem] items-center gap-2">
              <span
                className={
                  row.destinationType === "wallet"
                    ? "text-primary-700"
                    : row.money.amountMinor < 0
                      ? "text-danger"
                      : "text-success"
                }
              >
                {row.money.amountMinor > 0 ? "+" : ""}
                {dashboardMoney(row.money)}
              </span>
              {transactionAction.render(row)}
            </div>
          ),
        };
      return column;
    })
    .filter(({ key }) => key !== "reference");
  return (
    <Panel
      title={title}
      className={
        recent
          ? "md:grid md:h-full md:grid-rows-[auto_minmax(0,1fr)] md:rounded-[24px] md:bg-gray-50 md:p-2 md:[&>div:first-child]:px-3"
          : "paysplit-mobile-ledger md:rounded-[24px] md:border-border md:bg-gray-50 md:p-2 md:[&>div:first-child]:px-3"
      }
      actions={
        <div
          className={
            mobileToolbar || recent
              ? "hidden flex-wrap items-center gap-2 md:flex"
              : "flex flex-wrap items-center gap-3"
          }
        >
          {walletActivity ? (
            <>
              <LedgerSearch
                value={walletSearch}
                onChange={(value) => {
                  setPageIndex(0);
                  setWalletSearch(value);
                }}
              />
              <Tabs
                items={walletTypes}
                value={walletFilter}
                label="Wallet activity type"
                onChange={(value) => {
                  setPageIndex(0);
                  setWalletFilter(value);
                }}
              />
            </>
          ) : null}
          {onSearchChange ? (
            <LedgerSearch
              value={search}
              onChange={(value) => {
                setPageIndex(0);
                onSearchChange(value);
              }}
            />
          ) : null}
          {onFilterChange ? (
            <Tabs
              items={
                recent
                  ? [
                      { key: "all", label: "All Transactions" },
                      { key: "wallet", label: "Wallets" },
                      { key: "beneficiary", label: "Beneficiaries" },
                      { key: "transfer", label: "Transfers" },
                    ]
                  : types
              }
              value={filter}
              onChange={(value) => {
                setPageIndex(0);
                onFilterChange(value);
              }}
              label="Transaction type"
              guideAnchor="ledger-filters"
            />
          ) : null}
        </div>
      }
    >
      <div className="md:hidden">
        <MobileActivityList
          rows={activity}
          emptyTitle={emptyTitle}
          onLoadMore={transactions.nextCursor ? onLoadMore : undefined}
        />
        {fullLedger}
      </div>
      <div
        className={`hidden md:block lg:[&_table]:overflow-hidden lg:[&_table]:rounded-[20px] lg:[&_table]:border-separate lg:[&_table]:border-spacing-0 lg:[&_table]:border lg:[&_table]:border-border lg:[&_table]:bg-surface lg:[&_th]:bg-surface lg:[&_td]:border-b lg:[&_td]:border-border lg:[&_tbody_tr:last-child_td]:border-b-0 ${recent ? "lg:[&_th:nth-child(2)]:w-[29%]" : "lg:[&_th:nth-child(2)]:w-[19%] lg:[&_th:nth-child(3)]:w-[22%] lg:[&_th:nth-child(5)]:w-[16%] lg:[&_th:last-child]:w-11"}`}
      >
        <DataTable
          label={title}
          columns={recent ? recentColumns : historyColumns}
          rows={{ data: desktopRows, nextCursor: null }}
          footer={
            <>
              <p className="px-2 py-2 text-sm text-field-hint">
                Showing {desktopRows.length} of {recent ? (recentCount ?? activity.length) : activity.length}{" "}
                {canLoadMore && !recent ? "loaded " : ""}activity entries
              </p>
              {recent ? (
                fullLedger
              ) : loadedPages > 1 || canLoadMore ? (
                <nav aria-label="Activity pages" className="ml-auto flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    className={`${pageButton} disabled:opacity-30`}
                    disabled={activePage === 0}
                    onClick={() => setPageIndex(activePage - 1)}
                    aria-label="Previous page"
                  >
                    ‹
                  </button>
                  {visiblePages.map((index, position) => (
                    <span key={index} className="flex items-center gap-1">
                      {index - (visiblePages[position - 1] ?? -1) > 1 ? (
                        <span aria-hidden="true">…</span>
                      ) : null}
                      <button
                        type="button"
                        className={`${pageButton} aria-[current=page]:bg-black aria-[current=page]:text-white`}
                        aria-current={index === activePage ? "page" : undefined}
                        onClick={() => setPageIndex(index)}
                      >
                        {index + 1}
                      </button>
                    </span>
                  ))}
                  <button
                    type="button"
                    className={`${pageButton} bg-gray-100 disabled:opacity-30`}
                    disabled={loadingMore || (activePage >= loadedPages - 1 && !canLoadMore)}
                    onClick={() => {
                      if (activePage < loadedPages - 1) setPageIndex(activePage + 1);
                      else {
                        setPageIndex(loadedPages);
                        onLoadMore?.();
                      }
                    }}
                    aria-label="Next page"
                  >
                    ›
                  </button>
                </nav>
              ) : null}
            </>
          }
          selectedIds={selected}
          onSelectionChange={setSelected}
          emptyState={
            <EmptyState
              title={
                search.trim() || filter !== "all" || term || walletFilter !== "all"
                  ? "No matching activity"
                  : (emptyTitle ?? "No activity yet")
              }
              description="Activities will be displayed here."
            />
          }
        />
        {desktopRows.length === 0 && canLoadMore ? (
          <Button size="sm" variant="outline" disabled={loadingMore} onClick={onLoadMore}>
            Load more
          </Button>
        ) : null}
        {desktopRows.length === 0 ? fullLedger : null}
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
                  guideAnchor="ledger-filters"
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
          <ExportIcon /> Export Statement CSV
        </Button>
      }
    >
      <ScreenContent
        {...(status ? { status } : {})}
        {...(message ? { message } : {})}
        {...(onRetry ? { onRetry } : {})}
        emptyTitle="No transactions yet"
      >
        <ProductGuide name="transactions" />
        <div className="md:-mx-4 md:rounded-[32px] md:border md:border-border md:bg-surface md:p-[15px]">
          <Ledger {...props} mobileToolbar />
        </div>
      </ScreenContent>
    </WebFrame>
  );
}

/** One transaction's receipt. Without a transaction it shows `message`, for example while it loads. */
export function ReceiptModal({
  transaction,
  message = "Loading receipt…",
  open,
  onClose,
  onExport,
  still = false,
}: {
  transaction?: Transaction | undefined;
  message?: string | undefined;
  open: boolean;
  onClose: () => void;
  onExport?: (() => void) | undefined;
  /** Replaces a receipt window already on screen, so it must not fade in again. */
  still?: boolean;
}) {
  const gate = useGate();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transaction Details"
      desktopPlacement="top-right"
      className={`paysplit-receipt-sheet ${still ? "animate-none! backdrop:animate-none!" : ""}`}
      mobilePage
      mobileTitle="Details"
      mobileToolbar
      width={480}
      actions={
        <Button
          className="w-full md:w-auto md:bg-transparent md:text-charcoal md:hover:bg-gray-50"
          disabled={!transaction}
          onClick={onExport}
          {...gate}
        >
          <ExportIcon /> Export
        </Button>
      }
    >
      {transaction ? (
        <div className="rounded-lg border border-border bg-surface">
          <div className="grid justify-items-center gap-2 border-b border-border bg-primary-50 p-5 text-center md:bg-surface">
            <p className="text-xs text-gray-700">Total Disbursed Amount</p>
            <p className="text-3xl font-semibold">
              <span className="md:hidden">{formatMoney(transaction.money)}</span>
              <span className="hidden md:inline">
                {dashboardMoney({
                  ...transaction.money,
                  amountMinor: Math.abs(transaction.money.amountMinor),
                })}
              </span>
            </p>
            <StatusBadge tone={transactionTones[transaction.status]}>
              <span className="capitalize">
                {transaction.status === "successful" ? "Success" : transaction.status}
              </span>
            </StatusBadge>
          </div>
          <dl className="grid gap-3 px-5 py-5 text-sm md:py-7">
            {[
              { label: "Recipient / Destination", value: transaction.destination },
              { label: "Destination Type", value: transaction.destinationType },
              {
                label: "Timestamp",
                value: `${formatDate(transaction.createdAt)} at ${transactionTime.format(new Date(transaction.createdAt))}`,
              },
              { label: "Settlement Reference", value: `Ref: ${transaction.reference}` },
              ...(transaction.reason ? [{ label: "What happened", value: transaction.reason }] : []),
            ].map(({ label, value }) => (
              <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-3">
                <dt className="text-field-hint">{label}</dt>
                <dd
                  className={`text-right font-medium [overflow-wrap:anywhere] ${label === "Destination Type" ? "capitalize" : ""}`}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p role="status" className="py-10 text-center text-sm text-field-hint">
          {message}
        </p>
      )}
    </Modal>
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
  return (
    <WebFrame active="/transactions" title="Transactions">
      <ScreenContent {...state}>
        <div className="md:-mx-4 md:rounded-[32px] md:border md:border-border md:bg-surface md:p-[15px]">
          <Ledger transactions={transactions} />
        </div>
        <ReceiptModal transaction={transaction} open={open} onClose={onClose} onExport={onExport} />
      </ScreenContent>
    </WebFrame>
  );
}

function ExportIcon() {
  return (
    <svg
      aria-hidden="true"
      className="mr-2 size-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 15V3m-4 4 4-4 4 4m3 5a2 2 0 0 1 2 2v4a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-4a2 2 0 0 1 2-2" />
    </svg>
  );
}
