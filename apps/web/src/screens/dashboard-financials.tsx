"use client";

import { formatMoney, formatPercent, type Money } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { CashPeriod } from "./fixtures";
import type { Partition } from "./overview";
import { focus } from "./shared";

const colors = { blue: "var(--color-primary-500)", green: "var(--color-charcoal)" };
const panel = "min-w-0 rounded-[18px] bg-surface p-3 md:p-5";
const zero: Money = { amountMinor: 0, currency: "NGN" };

export function dashboardMoney(value: Money) {
  return formatMoney(value).replace(/\.00$/, "");
}

export function SalaryPartition({
  parts,
  remaining,
  planned,
}: {
  parts: readonly Partition[];
  remaining: Money;
  planned?: boolean | undefined;
}) {
  const allocations = parts.filter((part) => part.tone !== "gray");
  const rows = [
    { label: "Wallets", tone: "blue" },
    { label: "Beneficiaries", tone: "green" },
  ].map(({ label, tone }) => ({
    label,
    tone,
    money: {
      ...zero,
      amountMinor: allocations.reduce(
        (total, part) => total + (part.tone === tone ? part.money.amountMinor : 0),
        0,
      ),
    },
  }));
  const total = rows.reduce((sum, row) => sum + row.money.amountMinor, remaining.amountMinor);
  const remainingBasisPoints =
    parts.find((part) => part.tone === "gray")?.basisPoints ??
    (total > 0 ? Math.round((remaining.amountMinor / total) * 10_000) : null);

  return (
    <section aria-label="Salary Partition" className={panel}>
      <div className="-mt-2 flex items-center justify-between gap-2">
        <h2 className="text-base font-medium">Salary Partition</h2>
        <Link
          href="/split-rules"
          className={`flex min-h-11 items-center gap-2 text-sm text-primary-700 ${focus}`}
        >
          <span className="underline underline-offset-2">See Rules</span>
          <span aria-hidden="true" className="mr-1 size-2 rotate-45 border-t border-r" />
        </Link>
      </div>
      <div className="rounded-[20px] border border-border px-4 py-4 sm:px-5 sm:py-5">
        <div className="relative mx-auto grid size-[min(12.5rem,100%)] aspect-square place-items-center">
          <svg viewBox="0 0 200 200" className="absolute inset-0 size-full" aria-hidden="true">
            <g fill="none" strokeWidth="10.8" strokeLinecap="round">
              <path d="M47.9 175.7 A88.6 88.6 0 0 1 90.8 15.9" stroke={colors.blue} />
              <path d="M110.9 15.9 A88.6 88.6 0 0 1 152.1 175.7" stroke={colors.green} />
            </g>
            <circle
              cx="100"
              cy="104"
              r="74"
              fill="none"
              stroke="var(--color-gray-300)"
              strokeDasharray="8 8"
            />
          </svg>
          <div className="relative mt-2 grid max-w-[64%] gap-1.5 text-center">
            <p className="text-[10px] leading-3 font-medium">
              Spend Account
              <br />
              Remainder
            </p>
            <p className="text-[22px] leading-none font-semibold tabular-nums [overflow-wrap:anywhere]">
              {dashboardMoney(remaining)}
            </p>
            {remainingBasisPoints === null ? null : (
              <p className="text-[10px] text-field-hint">
                {formatPercent(Math.round(remainingBasisPoints / 100) * 100)} Left for Living
              </p>
            )}
          </div>
        </div>
        {planned ? <p className="text-center text-xs text-field-hint">Planned for your next salary</p> : null}
        <ul className="mt-4 grid grid-cols-2 gap-3">
          {rows.map(({ label, money, tone }) => {
            const detail = (
              <>
                <span
                  aria-hidden="true"
                  className="w-1 shrink-0 rounded-full"
                  style={{ background: tone === "blue" ? colors.blue : colors.green }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-lg leading-tight font-medium tabular-nums [overflow-wrap:anywhere]">
                    {dashboardMoney(money)}
                  </p>
                  <p className="mt-1 text-xs text-field-hint [overflow-wrap:anywhere]">{label}</p>
                </div>
              </>
            );
            return (
              <li key={label} className="min-w-0">
                {allocations.length ? (
                  <div className="flex items-stretch gap-2">{detail}</div>
                ) : (
                  <Link
                    href={tone === "blue" ? "/destinations" : "/destinations?tab=beneficiaries"}
                    className={`flex min-h-11 items-stretch gap-2 rounded ${focus}`}
                  >
                    {detail}
                    <span
                      aria-hidden="true"
                      className="mr-1 size-2 shrink-0 rotate-45 self-center border-t border-r"
                    />
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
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
  { key: "beneficiary", label: "Recipient/Beneficiaries", tone: "green" },
] as const;
const ticks = [3, 2, 1, 0, -1, -2, -3];

function CashPlot({ periods }: { periods: readonly CashPeriod[] }) {
  const max = Math.max(
    1,
    ...periods.flatMap((period) => series.map(({ key }) => Math.abs(period[key].amountMinor))),
  );
  const step = Math.ceil(max / 3);
  return (
    <>
      <div aria-hidden="true" className="grid min-w-0 grid-cols-[2.625rem_minmax(0,1fr)]">
        <div className="relative h-[18.625rem] text-left text-[10px] whitespace-nowrap tabular-nums text-field-hint">
          {ticks.map((tick, index) => (
            <span key={tick} className="absolute -translate-y-1/2" style={{ top: `${8 + index * 14}%` }}>
              {axisMoney.format((tick * step) / 100)}
            </span>
          ))}
        </div>
        <div
          className="relative grid h-[18.625rem] border-b border-l border-border"
          style={{ gridTemplateColumns: `repeat(${periods.length}, minmax(0,1fr))` }}
        >
          {ticks.map((tick, index) => (
            <span
              key={tick}
              className={`absolute inset-x-0 border-t ${tick ? "border-border/45" : "border-dashed border-charcoal/55"}`}
              style={{ top: `${8 + index * 14}%` }}
            />
          ))}
          {periods.map((period, index) => {
            const selected = index === periods.length - 1;
            return (
              <div
                key={period.label}
                className={`relative grid min-w-0 justify-items-center border-l border-dashed ${selected ? "border-charcoal/55" : "border-border/60"}`}
              >
                {selected ? (
                  <span className="absolute top-1/2 left-0 z-10 size-2.5 -translate-1/2 rounded-full border border-primary-500 bg-surface" />
                ) : null}
                {series.map(({ key, tone }) => {
                  const amount =
                    key === "beneficiary" ? -Math.abs(period[key].amountMinor) : period[key].amountMinor;
                  if (!amount) return null;
                  const outflow = amount < 0;
                  const color = colors[tone];
                  return (
                    <span
                      key={key}
                      className={`absolute w-[58%] max-w-[26px] ${outflow ? "top-1/2 border-b-2" : "bottom-1/2 border-t-2"} ${selected ? (outflow ? "rounded-b-xl" : "rounded-t-xl") : ""}`}
                      style={{
                        height: `${(Math.abs(amount) / (step * 3)) * 42}%`,
                        borderColor: color,
                        background: selected
                          ? color
                          : `linear-gradient(${outflow ? "0deg" : "180deg"}, color-mix(in srgb, ${color} 14%, transparent), transparent)`,
                      }}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
        <div
          className="col-start-2 mt-3 grid text-center text-xs leading-tight text-field-hint"
          style={{ gridTemplateColumns: `repeat(${periods.length}, minmax(0,1fr))` }}
        >
          {periods.map(({ label }) => (
            <span key={label} className="mx-auto max-w-[2.5rem] px-0.5 [overflow-wrap:anywhere]">
              {label}
            </span>
          ))}
        </div>
      </div>
      <ul className="sr-only">
        {periods.map((item) => (
          <li key={item.label}>
            {item.label}: {series.map(({ label, key }) => `${label} ${formatMoney(item[key])}`).join(", ")}
          </li>
        ))}
      </ul>
    </>
  );
}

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
  const rangeIndex = Math.min(range, ranges.length - 1);
  const shown = ranges[rangeIndex] ?? [];
  const hasActivity = periods.some(
    ({ wallet, beneficiary }) => wallet.amountMinor || beneficiary.amountMinor,
  );
  return (
    <section
      aria-label="Salary Allocation & Split Cash Flow"
      className={`${panel} grid content-start gap-3 py-5`}
    >
      <h2 className="text-sm font-medium">Salary Allocation &amp; Split Cash Flow</h2>
      {hasActivity ? (
        <>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <p className="text-2xl leading-tight font-semibold tabular-nums [overflow-wrap:anywhere]">
              {dashboardMoney(balance)}
            </p>
            <p className="text-xs text-field-hint">
              <strong className={changeBasisPoints < 0 ? "text-danger" : "text-success"}>
                {changeBasisPoints > 0 ? "+" : ""}
                {formatPercent(changeBasisPoints)}
              </strong>{" "}
              from last month
            </p>
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {series.map(({ label, tone }) => (
              <li key={label} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-[7px] rounded-full"
                  style={{ background: colors[tone] }}
                />
                {label}
              </li>
            ))}
          </ul>
          <label className="relative grid min-h-11 w-fit max-w-full items-center">
            <span className="sr-only">Cash flow date range</span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 inset-y-1.5 rounded-xl border border-border bg-canvas"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 size-2 rotate-45 border-r border-b"
            />
            <select
              value={rangeIndex}
              onChange={(event) => setRange(Number(event.currentTarget.value))}
              className={`relative min-h-11 max-w-full appearance-none rounded-xl bg-transparent py-1 pr-8 pl-2.5 text-sm ${focus}`}
            >
              {ranges.map((items, index) => (
                <option key={items[0]?.label} value={index}>
                  {items[0]?.label}
                  {items.length > 1 ? ` - ${items.at(-1)?.label}` : ""}
                </option>
              ))}
            </select>
          </label>
          <CashPlot periods={shown} />
        </>
      ) : (
        <div className="grid min-h-[12rem] content-end justify-items-center gap-4 text-center">
          <Image src="/app-design/cash-flow-empty.svg" alt="" width={103} height={66} unoptimized />
          <p className="text-sm font-medium">No Information Yet</p>
        </div>
      )}
    </section>
  );
}
