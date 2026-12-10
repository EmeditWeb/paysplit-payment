/** Nigeria is UTC+1 all year, with no daylight saving. */
const lagosOffsetMs = 60 * 60 * 1000;

/**
 * The next expected payday (today counts), as midnight in Lagos. Days past a month's end clamp to its last day, so
 * 31 means "the last day" in every month. For display only: a payday never triggers a split.
 */
export function nextPayday(payday: number, now: Date): Date {
  const lagos = new Date(now.getTime() + lagosOffsetMs);
  const inMonth = (month: number) => {
    const lastDay = new Date(Date.UTC(lagos.getUTCFullYear(), month + 1, 0)).getUTCDate();
    return Date.UTC(lagos.getUTCFullYear(), month, Math.min(payday, lastDay));
  };
  const today = Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate());
  const thisMonth = inMonth(lagos.getUTCMonth());
  return new Date((thisMonth >= today ? thisMonth : inMonth(lagos.getUTCMonth() + 1)) - lagosOffsetMs);
}
