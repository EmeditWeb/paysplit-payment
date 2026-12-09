"use client";

import { type CursorPage, Modal } from "@paysplit/ui";
import { useState } from "react";
import type { Transaction } from "./fixtures";
import { MobileActivityList } from "./mobile-activity-list";
import { focus, Tabs } from "./shared";

const filters = [
  { key: "all", label: "All" },
  { key: "in", label: "Money In" },
  { key: "out", label: "Money Out" },
] as const;

export function MobileDestinationActivity({
  transactions,
  open,
  onClose,
}: {
  transactions: CursorPage<Transaction>;
  open: boolean;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("all");
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const rows = transactions.data.filter(
    (row) =>
      (filter === "all" || (filter === "in" ? row.money.amountMinor > 0 : row.money.amountMinor < 0)) &&
      (!query || `${row.destination} ${row.reference}`.toLowerCase().includes(query)),
  );

  return (
    <Modal open={open} onClose={onClose} title="All Activities" mobilePage>
      <div className="grid gap-4">
        <label>
          <span className="sr-only">Search activity</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Search"
            className={`h-11 w-full rounded-sm border border-border bg-surface px-3 ${focus}`}
          />
        </label>
        <Tabs items={filters} value={filter} onChange={setFilter} label="Activity type" />
        <MobileActivityList rows={rows} />
      </div>
    </Modal>
  );
}
