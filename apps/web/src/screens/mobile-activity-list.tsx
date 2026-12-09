import { Button, EmptyState, formatMoney, StatusBadge } from "@paysplit/ui";
import Link from "next/link";
import { type Transaction, transactionTones } from "./fixtures";
import { focus, formatDate } from "./shared";

const month = new Intl.DateTimeFormat("en-NG", { month: "long", timeZone: "Africa/Lagos" });

export function MobileActivityList({
  rows,
  onLoadMore,
}: {
  rows: readonly Transaction[];
  onLoadMore?: (() => void) | undefined;
}) {
  if (!rows.length) return <EmptyState title="No transactions yet" illustration="history" />;
  return (
    <>
      <ul className="grid">
        {rows.map((row, index) => {
          const previous = index ? rows[index - 1]?.createdAt.slice(0, 7) : undefined;
          const newMonth = row.createdAt.slice(0, 7) !== previous;
          return (
            <li key={row.id}>
              {newMonth ? (
                <p className="bg-gray-50 px-3 py-2 text-sm font-medium">
                  {month.format(new Date(row.createdAt))}
                </p>
              ) : null}
              <Link
                href={`/transactions/${row.id}`}
                className={`grid min-h-[64px] grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-center gap-2 border-b border-border px-3 py-2 ${focus}`}
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{row.destination}</p>
                  <time dateTime={row.createdAt} className="text-xs text-gray-700">
                    {formatDate(row.createdAt)}
                  </time>
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-sm font-semibold break-words tabular-nums">{formatMoney(row.money)}</p>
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
