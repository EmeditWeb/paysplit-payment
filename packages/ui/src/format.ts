export type Money = { amountMinor: number; currency: "NGN" };

const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const percentage = new Intl.NumberFormat("en-NG", {
  style: "percent",
  maximumFractionDigits: 2,
});

export function formatMoney({ amountMinor }: Money): string {
  const minor = BigInt(amountMinor);
  const whole = minor / 100n;
  const remainder = minor % 100n;
  const fraction = String(remainder < 0n ? -remainder : remainder).padStart(2, "0");
  return naira
    .formatToParts(whole === 0n && minor < 0n ? -0 : whole)
    .map((part) => (part.type === "fraction" ? fraction : part.value))
    .join("");
}

export function formatPercent(basisPoints: number): string {
  return percentage.format(basisPoints / 10000);
}

const lagosHour = new Intl.DateTimeFormat("en-GB", {
  hour: "numeric",
  hourCycle: "h23",
  timeZone: "Africa/Lagos",
});

/** Members are in Nigeria, so greet by Lagos time, not the server's clock. */
export function greeting(now = new Date()): string {
  const hour = Number(lagosHour.format(now));
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}
