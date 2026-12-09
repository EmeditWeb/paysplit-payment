"use client";

import { EmptyState } from "@paysplit/ui";
import { useState } from "react";
import type { Transaction } from "./fixtures";
import { formatDate, Tabs } from "./shared";

const filters = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "read", label: "Read" },
] as const;

export function MobileNotifications({ transactions }: { transactions: readonly Transaction[] }) {
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("all");
  const [read, setRead] = useState<readonly string[]>([]);
  const visible = transactions.filter(
    ({ id }) => filter === "all" || read.includes(id) === (filter === "read"),
  );
  return (
    <div className="grid gap-4 md:hidden">
      <Tabs items={filters} value={filter} onChange={setFilter} label="Notification filters" />
      {visible.length ? (
        <ul className="grid gap-2">
          {visible.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="grid min-h-11 w-full gap-1 rounded-2xl border border-border bg-surface p-4 text-left focus-visible:outline-2 focus-visible:outline-primary-600"
                onClick={() =>
                  setRead((current) => (current.includes(item.id) ? current : [...current, item.id]))
                }
              >
                <span className="font-semibold">{item.destination}</span>
                <span className="text-sm text-gray-700 capitalize">{item.status}</span>
                <time dateTime={item.createdAt} className="text-xs text-gray-700">
                  {formatDate(item.createdAt)}
                </time>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={filter === "all" ? "No notifications yet" : `No ${filter} notifications`}
          description="Updates about wallets and salary splits will appear here."
        />
      )}
    </div>
  );
}
