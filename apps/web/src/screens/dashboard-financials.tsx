"use client";

import { formatMoney, formatPercent, type Money } from "@paysplit/ui";
import Link from "next/link";
import { useState } from "react";
import type { CashPeriod } from "./fixtures";
import type { Partition } from "./overview";
import { focus } from "./shared";

const colors = {
  blue: "var(--color-primary-500)",
  green: "var(--color-charcoal)",
  gray: "var(--color-gray-150)",
};
const ringRadius = 88.6;
const ringWidth = 10.8;
const arcGap = 260;
const panelStyle = "min-w-0 rounded-[20px] border border-border bg-surface px-3 py-4 md:px-5";

export function SalaryPartition({
  parts,
  remaining,
  planned,
}: {
  parts: readonly Partition[];
  remaining: Money;
  /** The amounts are what the rules will do with the next salary, not money that has moved. */
  planned?: boolean | undefined;
}) {
  let offset = 0;
  const arcs = parts.map((part) => {
    const length = Math.max(0, Math.min(10_000 - offset, part.basisPoints));
    const arc = { ...part, offset, length };
    offset += length;
    return arc;
  });
  const available = parts.find((part) => part.tone === "gray");
  const allocations = parts.filter((part) => part.tone !== "gray");
  return (
    <section aria-label="Salary Partition" className={`${panelStyle}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Salary Partition</h2>
        <Link
          href="/split-rules"
          className={`flex min-h-12 items-center gap-1 text-sm font-medium text-primary-700 ${focus}`}
        >
          See Rules <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="relative mx-auto grid size-[min(12.5rem,100%)] aspect-square place-items-center">
        <svg viewBox="0 0 200 200" className="absolute inset-0 size-full" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r={ringRadius}
            fill="none"
            stroke="var(--color-gray-100)"
            strokeWidth={ringWidth}
          />
          {arcs
            .filter(({ length }) => length > 0)
            .map(({ label, tone, length, offset: position }) => (
              <circle
                key={label}
                cx="100"
                cy="100"
                r={ringRadius}
                fill="none"
                stroke={colors[tone]}
                strokeWidth={ringWidth}
                pathLength="10000"
                strokeLinecap="round"
                strokeDasharray={`${Math.max(1, length - arcGap)} 10000`}
                strokeDashoffset={-position - arcGap / 2}
                transform="rotate(-90 100 100)"
              />
            ))}
        </svg>
        <div className="relative max-w-[70%] text-center">
          <p className="text-xs leading-4 text-field-hint">
            <span className="md:hidden">
              Spend Account
              <br />
              Remainder
            </span>
            <span className="hidden md:inline">Salary Remaining</span>
          </p>
          <p className="my-1 text-xl leading-tight font-semibold tabular-nums [overflow-wrap:anywhere]">
            {formatMoney(remaining)}
          </p>
          {available ? (
            <p className="text-xs text-field-hint">{formatPercent(available.basisPoints)} Left for Living</p>
          ) : null}
        </div>
      </div>
      {planned ? (
        <p className="mt-3 text-center text-sm text-field-hint">Planned for your next salary</p>
      ) : null}
      {allocations.length ? (
        <ul className="mt-4 grid grid-cols-2 gap-3 px-2 pb-2">
          {allocations.map(({ label, money, tone }) => (
            <li
              key={label}
              className="min-w-0 rounded-l-sm border-l-4 pl-2"
              style={{ borderColor: colors[tone] }}
            >
              <p className="text-base font-semibold tabular-nums [overflow-wrap:anywhere]">
                {formatMoney(money)}
              </p>
              <p className="text-xs text-field-hint [overflow-wrap:anywhere]">{label}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-center text-sm text-field-hint">No salary has been split yet.</p>
      )}
    </section>
  );
}

const axisMoney = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  notation: "compact",
  maximumFractionDigits: 1,
});
const series = [
  { key: "wallet", label: "Wallets", tone: "blue" },
  { key: "beneficiary", label: "Recipients/Beneficiaries", tone: "green" },
] as const;

export function CashFlow({
  periods,
  balance,
  changeBasisPoints,
}: {
  periods: readonly CashPeriod[];
  balance: Money;
  changeBasisPoints: number;
}) {
  const [range, setRange] = useState(0);
  const ranges = Array.from({ length: Math.ceil(periods.length / 6) }, (_, index) => {
    const end = periods.length - index * 6;
    return periods.slice(Math.max(0, end - 6), end);
  });
  const shown = ranges[Math.min(range, ranges.length - 1)] ?? [];
  const max = Math.max(
    1,
    ...shown.flatMap((period) => series.map(({ key }) => Math.abs(period[key].amountMinor))),
  );
  const step = Math.max(1, Math.ceil(max / 3));
  const ticks = [3, 2, 1, 0, -1, -2, -3];
  return (
    <section aria-label="Salary Allocation & Split Cash Flow" className={`${panelStyle} grid gap-3`}>
      <h2 className="text-sm font-semibold">Salary Allocation &amp; Split Cash Flow</h2>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="text-2xl font-semibold tabular-nums [overflow-wrap:anywhere]">{formatMoney(balance)}</p>
        {shown.length ? (
          <p className="text-xs text-field-hint">
            <strong className={changeBasisPoints < 0 ? "text-danger" : "text-success"}>
              {changeBasisPoints > 0 ? "+" : ""}
              {formatPercent(changeBasisPoints)}
            </strong>{" "}
            from last month
          </p>
        ) : null}
      </div>
      {shown.length ? (
        <>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-field-hint">
            {series.map(({ label, tone }) => (
              <li key={label} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ background: colors[tone] }}
                />
                {label}
              </li>
            ))}
          </ul>
          <label className="flex w-fit max-w-full">
            <span className="sr-only">Cash flow date range</span>
            <select
              value={Math.min(range, ranges.length - 1)}
              onChange={(event) => setRange(Number(event.currentTarget.value))}
              className={`min-h-12 max-w-full rounded-lg border border-border bg-canvas px-2 text-xs ${focus}`}
            >
              {ranges.map((items, index) => (
                <option key={items[0]?.label} value={index}>
                  {items[0]?.label}
                  {items.length > 1 ? ` to ${items.at(-1)?.label}` : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="relative mt-2 h-[17rem] min-w-0" aria-hidden="true">
            <div className="absolute inset-x-0 inset-y-0 flex flex-col justify-between">
              {ticks.map((tick) => (
                <div className="flex items-center gap-2" key={tick}>
                  <span className="w-10 shrink-0 text-right text-[10px] tabular-nums text-field-hint">
                    {axisMoney.format((tick * step) / 100)}
                  </span>
                  <span className={`h-px flex-1 ${tick === 0 ? "bg-gray-300" : "bg-border"}`} />
                </div>
              ))}
            </div>
            <div
              className="absolute inset-x-0 inset-y-[7px] ml-12 grid"
              style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
            >
              {shown.map((item) => (
                <div key={item.label} className="relative flex min-w-0 justify-center gap-1">
                  {series.map(({ key, tone }) => (
                    <div className="relative h-full w-2.5 max-w-[28%]" key={key}>
                      <span
                        className={`absolute inset-x-0 ${item[key].amountMinor < 0 ? "top-1/2 rounded-b-sm" : "bottom-1/2 rounded-t-sm"}`}
                        style={{
                          height: `${Math.min(50, (Math.abs(item[key].amountMinor) / (step * 3)) * 50)}%`,
                          background: colors[tone],
                        }}
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div
            aria-hidden="true"
            className="ml-12 grid gap-1 text-center text-[10px] text-field-hint"
            style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
          >
            {shown.map(({ label }) => (
              <span key={label} className="[overflow-wrap:anywhere]">
                {label}
              </span>
            ))}
          </div>
          <ul className="sr-only">
            {shown.map((item) => (
              <li key={item.label}>
                {item.label}:{" "}
                {series.map(({ label, key }) => `${label} ${formatMoney(item[key])}`).join(", ")}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="grid min-h-36 place-items-center text-sm text-field-hint">No cash flow yet</p>
      )}
    </section>
  );
}
