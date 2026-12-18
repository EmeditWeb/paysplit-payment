import { Button, EmptyState, formatMoney, StatusBadge } from "@paysplit/ui";
import Link from "next/link";
import { type Transaction, transactionTones } from "./fixtures";
import { focus, formatDate } from "./shared";

const month = new Intl.DateTimeFormat("en-NG", { month: "long", timeZone: "Africa/Lagos" });

export function MobileActivityList({
  rows,
  emptyTitle = "No transactions yet",
  onLoadMore,
}: {
  rows: readonly Transaction[];
  emptyTitle?: string | undefined;
  onLoadMore?: (() => void) | undefined;
}) {
  if (!rows.length) return <EmptyState title={emptyTitle} illustration="history" />;
  return (
    <>
      <ul className="grid">
        {rows.map((row, index) => {
          const previous = index ? rows[index - 1]?.createdAt.slice(0, 7) : undefined;
          const newMonth = row.createdAt.slice(0, 7) !== previous;
          return (
            <li key={row.id} className="mb-2">
              {newMonth ? (
                <p className="flex items-center gap-3 py-2 text-sm font-semibold after:h-px after:flex-1 after:bg-border">
                  {month.format(new Date(row.createdAt))}
                </p>
              ) : null}
              <Link
                href={`/transactions/${row.id}`}
                scroll={false}
                data-guide-anchor={!index ? "ledger-receipt" : undefined}
                className={`grid min-h-[64px] grid-cols-[minmax(0,1fr)_minmax(0,42%)] items-center gap-3 rounded-xl bg-surface px-3 py-2.5 ${focus}`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold [overflow-wrap:anywhere]">{row.destination}</p>
                  <time dateTime={row.createdAt} className="text-xs text-gray-700">
                    {formatDate(row.createdAt)}
                  </time>
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-sm font-semibold tabular-nums [overflow-wrap:anywhere]">
                    {formatMoney(row.money)}
                  </p>
                  <StatusBadge tone={transactionTones[row.status]}>
                    <span className="capitalize">{row.status}</span>
                  </StatusBadge>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {onLoadMore ? (
        <Button type="button" size="sm" variant="outline" onClick={onLoadMore}>
          Load more
        </Button>
      ) : null}
    </>
  );
}
