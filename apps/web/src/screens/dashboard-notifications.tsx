"use client";

import type { NotificationView } from "@paysplit/contracts";
import { EmptyState } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { focus, formatDate } from "./shared";

const filters = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "read", label: "Read" },
] as const;

const dayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Lagos",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function DashboardNotifications({
  notifications,
  referenceDate,
  onOpen,
  onReadAll,
}: {
  notifications: readonly NotificationView[];
  referenceDate: string;
  /** Pressed, and on its way to the page it is about. */
  onOpen: (item: NotificationView) => void;
  onReadAll: () => void;
}) {
  const today = new Date(referenceDate);
  const yesterday = new Date(today.getTime() - 86_400_000);
  const todayKey = dayKey.format(today);
  const yesterdayKey = dayKey.format(yesterday);
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("all");
  const groups = new Map<string, NotificationView[]>();
  for (const item of notifications) {
    if (filter !== "all" && item.read !== (filter === "read")) continue;
    const key = dayKey.format(new Date(item.createdAt));
    const date = key === todayKey ? "Today" : key === yesterdayKey ? "Yesterday" : formatDate(item.createdAt);
    const group = groups.get(date);
    if (group) group.push(item);
    else groups.set(date, [item]);
  }

  return (
    <div className="grid content-start gap-4">
      <div className="-mx-4 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 pb-3 sm:-mx-6 sm:px-6 md:mx-0 md:border-0 md:px-0">
        <fieldset aria-label="Notification filters" className="inline-flex rounded-xl bg-gray-100 p-0.5">
          {filters.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`min-h-12 rounded-[10px] px-2.5 text-sm aria-pressed:bg-surface aria-pressed:font-medium ${focus}`}
            >
              {label}
            </button>
          ))}
        </fieldset>
        {notifications.some((n) => !n.read) ? (
          <button
            type="button"
            onClick={onReadAll}
            className={`min-h-12 rounded-sm px-2 text-sm font-medium text-primary-700 ${focus}`}
          >
            Mark all as read
          </button>
        ) : null}
      </div>
      {groups.size ? (
        [...groups].map(([date, items]) => (
          <section key={date} aria-label={date}>
            <h3 className="mb-2 text-base font-semibold">{date}</h3>
            <ul className="grid gap-3">
              {items.map((item) => {
                const icon = item.kind === "account" ? "transfer" : item.kind;
                return (
                  <li key={item.id}>
                    <Link
                      href={item.link}
                      // A receipt opens over this page, so the page must not jump to the top.
                      scroll={!item.link.startsWith("/transactions/")}
                      className={`grid min-h-[69px] w-full grid-cols-[1.875rem_minmax(0,1fr)_0.5rem] items-center gap-3 rounded-xl bg-surface px-3 py-3 text-left no-underline hover:bg-gray-50 ${focus}`}
                      onClick={() => onOpen(item)}
                    >
                      <Image
                        src={`/app-design/activity-${icon}.svg`}
                        width={28}
                        height={28}
                        alt=""
                        unoptimized
                      />
                      <span className="min-w-0">
                        <span className="block text-base leading-5 font-medium">{item.title}</span>
                        <span className="mt-1 block text-sm text-gray-700 [overflow-wrap:anywhere]">
                          {item.body}
                        </span>
                      </span>
                      {!item.read ? (
                        <span className="mt-1 size-2 rounded-full bg-primary-600">
                          <span className="sr-only">Unread</span>
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      ) : (
        <EmptyState
          illustration={null}
          title={filter === "all" ? "No notifications yet" : `No ${filter} notifications`}
          description="Updates about wallets and salary splits will appear here."
        />
      )}
    </div>
  );
}
