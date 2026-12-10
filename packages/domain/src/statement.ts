export const statementPeriods = ["This month", "Last month", "Last 3 months", "Last 12 months"] as const;
export type StatementPeriod = (typeof statementPeriods)[number];

/** The first and last day of a period, such as 2026-12-01, as calendar days in Nigeria. Both are included. */
export function statementDays(period: StatementPeriod, now: Date): { from: string; to: string } {
  // Nigeria is UTC+1 all year.
  const lagos = new Date(now.getTime() + 60 * 60 * 1000);
  // Day 0 of a month is the last day of the one before it.
  const day = (monthOffset: number, date: number) =>
    new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth() + monthOffset, date))
      .toISOString()
      .slice(0, 10);
  if (period === "Last month") return { from: day(-1, 1), to: day(0, 0) };
  const back = { "This month": 0, "Last 3 months": -2, "Last 12 months": -11 }[period];
  return { from: day(back, 1), to: day(0, lagos.getUTCDate()) };
}
