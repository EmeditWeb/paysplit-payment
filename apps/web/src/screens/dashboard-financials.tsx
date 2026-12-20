"use client";

import { formatMoney, formatPercent, type Money } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { CashPeriod } from "./fixtures";
import type { Partition } from "./overview";
import { focus } from "./shared";

const colors = { blue: "var(--color-primary-500)", green: "var(--color-charcoal)" };
const panel = "min-w-0 rounded-[18px] bg-surface p-3 md:border md:border-border md:p-5";
const zero: Money = { amountMinor: 0, currency: "NGN" };

/**
 * How far each partition stops short of the next, out of 10,000 around the ring. The rounded ends reach 4.5 units past
 * each stroke (about 93 out of 10,000 on this ring), so this leaves a small gap between the two parts, as in Figma.
 */
const partitionGap = 126;

export function dashboardMoney(value: Money) {
  return formatMoney(value).replace(/\.00$/, "");
}

export function hasCashFlow(periods: readonly CashPeriod[]) {
  return periods.some(({ wallet, beneficiary }) => wallet.amountMinor || beneficiary.amountMinor);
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
  const empty = total === 0 && allocations.length === 0;
  const remainingBasisPoints =
    parts.find((part) => part.tone === "gray")?.basisPoints ??
    (total > 0 ? Math.round((remaining.amountMinor / total) * 10_000) : null);

  return (
    <section aria-label="Salary Partition" className={`${panel} md:bg-gray-50 md:p-2`}>
      <div className="-mt-2 flex items-center justify-between gap-2 md:mt-0 md:px-3">
        <h2 className="text-base font-medium">Salary Partition</h2>
        <Link
          href="/split-rules"
          data-guide-anchor="run-now-link"
          className={`flex min-h-11 items-center gap-2 text-sm text-primary-700 ${focus}`}
        >
          <span>See Rules</span>
          <span aria-hidden="true" className="mr-1 size-2 rotate-45 border-t border-r" />
        </Link>
      </div>
      <div className="rounded-[20px] border border-border bg-surface px-4 py-4 sm:px-5 sm:py-5">
        <div
          data-guide-anchor="salary-partition"
          className="relative mx-auto grid size-[min(12.5rem,100%)] aspect-square place-items-center md:my-6 md:size-[min(14rem,100%)]"
        >
          <svg viewBox="0 0 200 200" className="absolute inset-0 size-full" aria-hidden="true">
            <circle
              cx="100"
              cy="100"
              r="77"
              fill="none"
              stroke="var(--color-gray-150)"
              strokeWidth="9"
              className={empty ? "hidden md:block" : undefined}
            />
            {empty ? (
              <g className="md:hidden" data-empty-partition>
                <path
                  d="M92 23 A77 77 0 0 0 52 160"
                  fill="none"
                  stroke={colors.blue}
                  strokeWidth="9"
                  strokeLinecap="round"
                />
                <path
                  d="M108 23 A77 77 0 0 1 148 160"
                  fill="none"
                  stroke={colors.green}
                  strokeWidth="9"
                  strokeLinecap="round"
                />
              </g>
            ) : null}
            {rows.map(({ tone, money }) => {
              const share =
                total > 0
                  ? Math.max(0, Math.min(10_000, Math.round((money.amountMinor * 10_000) / total)))
                  : 0;
              return share ? (
                <circle
                  key={tone}
                  cx="100"
                  cy="100"
                  r="77"
                  pathLength={10_000}
                  fill="none"
                  stroke={tone === "blue" ? colors.blue : colors.green}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.max(1, share - 2 * partitionGap)} 10000`}
                  strokeDashoffset={-partitionGap}
                  transform={
                    tone === "blue"
                      ? "translate(200 0) scale(-1 1) rotate(-90 100 100)"
                      : "rotate(-90 100 100)"
                  }
                />
              ) : null;
            })}
            <circle
              cx="100"
              cy="100"
              r="64"
              fill="none"
              stroke="var(--color-gray-300)"
              strokeDasharray="6 8"
            />
          </svg>
          <div className="relative mt-2 grid max-w-[64%] gap-1.5 text-center md:mt-0">
            <p className="text-[10px] leading-3 font-medium">
              <span className="md:hidden">
                Spend Account
                <br />
                Remainder
              </span>
              <span className="hidden md:inline">Salary Remaining</span>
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
                  <p className="mt-1 text-xs text-field-hint [overflow-wrap:anywhere]">
                    <span className={empty ? "hidden md:inline" : undefined}>{label}</span>
                    {empty ? (
                      <span className="md:hidden">
                        {tone === "blue" ? "Savings Vaults" : "Transfers & Bills"}
                      </span>
                    ) : null}
                  </p>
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
const periodDate = new Intl.DateTimeFormat("en-NG", { month: "long", year: "numeric", timeZone: "UTC" });

/** With nothing to compare to, or no change, it is 0% with the sign of the amount beside it. */
function changeText(change: number | null, amountMinor: number) {
  if (!change) return amountMinor < 0 ? "-0%" : "+0%";
  return `${change > 0 ? "+" : ""}${formatPercent(change)}`;
}

function CashPlot({
  periods,
  previousPeriod,
}: {
  periods: readonly CashPeriod[];
  previousPeriod?: CashPeriod | undefined;
}) {
  const [position, setPosition] = useState<number | null>(null);
  const latest = periods.findLastIndex(
    ({ wallet, beneficiary }) => wallet.amountMinor !== 0 || beneficiary.amountMinor !== 0,
  );
  const selected = Math.min(position ?? (latest < 0 ? periods.length - 1 : latest), periods.length - 1);
  const current = periods[selected];
  if (!current) return null;

  const previous = periods[selected - 1] ?? previousPeriod;
  const selectedDate = current.month ? periodDate.format(new Date(current.month)) : current.label;
  const maximum = Math.max(
    1,
    ...periods.flatMap((period) => series.map(({ key }) => Math.abs(period[key].amountMinor))),
  );
  const step = Math.ceil(maximum / 3);
  const columns = { gridTemplateColumns: `repeat(${periods.length}, minmax(0,1fr))` };
  const markerPosition = ((selected + 0.5) / periods.length) * 100;
  const tooltipPosition =
    markerPosition <= 53
      ? { left: `calc(${markerPosition}% + .5rem)` }
      : { right: `calc(${100 - markerPosition}% + .5rem)` };
  const amounts = series.map(({ label, key, tone }) => {
    const amount = current[key];
    const amountMinor = key === "beneficiary" ? -Math.abs(amount.amountMinor) : amount.amountMinor;
    const prior = Math.abs(previous?.[key].amountMinor ?? 0);
    const change = prior ? Math.round(((Math.abs(amountMinor) - prior) / prior) * 10_000) : null;
    return {
      label,
      key,
      tone,
      value: `${amountMinor > 0 ? "+" : ""}${dashboardMoney({ ...amount, amountMinor })}`,
      change,
      changeLabel: changeText(change, amountMinor),
    };
  });
  return (
    <>
      <div className="grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)]">
        <div
          aria-hidden="true"
          className="relative h-[18.625rem] min-w-0 text-left text-[9px] whitespace-nowrap tabular-nums text-field-hint md:text-[10px]"
        >
          {ticks.map((tick, index) => (
            <span
              key={tick}
              className="absolute inset-x-0 -translate-y-1/2 overflow-hidden text-ellipsis pr-1.5"
              style={{ top: `${8 + index * 14}%` }}
            >
              {axisMoney.format((tick * step) / 100)}
            </span>
          ))}
        </div>
        <div className="paysplit-cashflow-plot relative h-[18.625rem] border-b border-l border-border">
          <div aria-hidden="true" className="absolute inset-0 grid" style={columns}>
            {ticks.map((tick, index) => (
              <span
                key={tick}
                className={`absolute inset-x-0 border-t ${tick ? "border-border/45" : "border-dashed border-charcoal/55"}`}
                style={{ top: `${8 + index * 14}%` }}
              />
            ))}
            {periods.map((period, index) => (
              <div
                key={period.label}
                className="relative grid min-w-0 justify-items-center border-l border-dashed border-border/60"
              >
                {series.map(({ key, tone }) => {
                  const amount =
                    key === "beneficiary" ? -Math.abs(period[key].amountMinor) : period[key].amountMinor;
                  if (!amount) return null;
                  const outflow = amount < 0;
                  const color = colors[tone];
                  return (
                    <span
                      key={key}
                      className={`absolute w-[35%] max-w-[16px] lg:max-w-none ${outflow ? "top-[calc(50%+2px)] border-b-2" : "bottom-[calc(50%+2px)] border-t-2"} ${index === selected ? (outflow ? "rounded-b-xl" : "rounded-t-xl") : ""}`}
                      style={{
                        height: `${(Math.abs(amount) / (step * 3)) * 42}%`,
                        borderColor: color,
                        background:
                          index === selected
                            ? color
                            : `linear-gradient(${outflow ? "0deg" : "180deg"}, color-mix(in srgb, ${color} 14%, transparent), transparent)`,
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 z-10 border-l border-dashed border-charcoal/55"
            style={{ left: `${markerPosition}%` }}
          >
            <span
              data-cashflow-marker
              className="absolute top-1/2 left-0 size-3 -translate-1/2 rounded-full border-2 border-primary-500 bg-surface"
            />
          </div>
          {periods.length > 1 ? (
            <label className="absolute inset-0 z-20 block">
              <span className="sr-only">Explore cash flow by period</span>
              <input
                type="range"
                min={0}
                max={periods.length - 1}
                step={1}
                value={selected}
                aria-valuetext={`${selectedDate}: ${amounts
                  .map(
                    ({ label, value, change, changeLabel }) =>
                      `${label} ${value}, ${change === null ? "no previous month activity" : `${changeLabel} from last month`}`,
                  )
                  .join("; ")}`}
                onChange={(event) => setPosition(event.currentTarget.valueAsNumber)}
                className="h-full w-full cursor-ew-resize touch-pan-y appearance-none bg-transparent opacity-0"
              />
            </label>
          ) : null}
          <div
            aria-hidden="true"
            data-cashflow-period={current.label}
            className="pointer-events-none absolute top-[28%] z-30 w-[min(8.25rem,43%)] rounded-lg border border-border bg-surface px-1.5 py-1.5 shadow-sm sm:px-2"
            style={tooltipPosition}
          >
            <p className="mb-1 text-[10px] leading-tight font-semibold sm:text-xs">{selectedDate}</p>
            {amounts.map(({ key, tone, value, change, changeLabel }) => (
              <div
                key={key}
                className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-1 py-0.5 text-[9px] leading-tight sm:text-[10px]"
              >
                <span className="size-1.5 self-center rounded-full" style={{ background: colors[tone] }} />
                <span className="min-w-0 flex flex-wrap items-baseline gap-x-1 font-medium tabular-nums [overflow-wrap:anywhere]">
                  {value}
                  <span className={!change ? "text-field-hint" : change < 0 ? "text-danger" : "text-success"}>
                    {change ? (
                      <span aria-hidden="true" className="mr-0.5">
                        {change > 0 ? "↑" : "↓"}
                      </span>
                    ) : null}
                    {changeLabel}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
        <div
          aria-hidden="true"
          className="col-start-2 mt-3 grid text-center text-xs leading-tight text-field-hint"
          style={columns}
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
  const previousPeriod = periods[periods.length - rangeIndex * 6 - shown.length - 1];
  const hasActivity = hasCashFlow(periods);
  return (
    <section
      id="salary-cash-flow"
      data-guide-anchor="cash-flow"
      aria-label="Salary Allocation & Split Cash Flow"
      className={`${panel} grid content-start gap-3 py-5 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:gap-x-4 lg:gap-y-2`}
    >
      <h2 className="text-sm font-medium lg:col-start-1 lg:row-start-1 lg:self-center">
        Salary Allocation &amp; Split Cash Flow
      </h2>
      {hasActivity ? (
        <>
          <div className="flex flex-wrap items-baseline gap-x-2 lg:col-span-3 lg:row-start-2 lg:self-center">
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
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs lg:col-start-2 lg:row-start-1 lg:self-center">
            {series.map(({ label, tone }) => (
              <li key={label} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-[7px] rounded-full"
                  style={{ background: colors[tone] }}
                />
                {tone === "green" ? (
                  <>
                    <span className="md:hidden">{label}</span>
                    <span className="hidden md:inline">Beneficiaries</span>
                  </>
                ) : (
                  label
                )}
              </li>
            ))}
          </ul>
          <label className="relative grid min-h-11 w-fit max-w-full items-center lg:col-start-3 lg:row-start-1">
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
              className={`paysplit-select relative min-h-11 max-w-full appearance-none rounded-xl bg-transparent py-1 pr-8 pl-2.5 text-sm ${focus}`}
            >
              {ranges.map((items, index) => (
                <option key={items[0]?.label} value={index}>
                  {items[0]?.label}
                  {items.length > 1 ? ` - ${items.at(-1)?.label}` : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="lg:col-span-3 lg:row-start-3 lg:mt-2">
            <CashPlot key={rangeIndex} periods={shown} previousPeriod={previousPeriod} />
          </div>
        </>
      ) : (
        <div className="grid min-h-[12rem] content-end justify-items-center gap-4 text-center md:hidden">
          <Image src="/app-design/cash-flow-empty.svg" alt="" width={103} height={66} unoptimized />
          <p className="text-sm font-medium text-field-hint">No Information Yet</p>
        </div>
      )}
      {!hasActivity && (
        <div className="hidden md:block lg:col-span-3 lg:row-start-2">
          <p className="text-2xl font-semibold tabular-nums">{dashboardMoney(balance)}</p>
          {shown.length ? (
            <CashPlot periods={shown} />
          ) : (
            <div className="mt-5 grid h-[18.625rem] place-items-center rounded border border-border bg-[repeating-linear-gradient(0deg,transparent,transparent_calc(2.625rem-1px),var(--color-border)_2.625rem)]">
              <p className="rounded bg-surface px-3 py-1 text-sm text-field-hint">No cash flow yet</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
