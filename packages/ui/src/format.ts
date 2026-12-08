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
