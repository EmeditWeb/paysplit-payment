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

/** "1234567.5" → "1,234,567.5": digits and one point, at most 2 decimals, with commas every three figures. */
export function groupAmount(text: string): string {
  const clean = text.replace(/[^\d.]/g, "");
  const point = clean.indexOf(".");
  const whole = (point === -1 ? clean : clean.slice(0, point)).replace(/^0+(?=\d)/, "");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return point === -1
    ? grouped
    : `${grouped || "0"}.${clean
        .slice(point + 1)
        .replace(/\./g, "")
        .slice(0, 2)}`;
}

/** For an amount box's onInput: adds commas as the member types and keeps the cursor after the same digit. */
export function onAmountInput(event: { currentTarget: HTMLInputElement }) {
  const box = event.currentTarget;
  const caret = box.selectionStart ?? box.value.length;
  const before = box.value.slice(0, caret).replace(/[^\d.]/g, "").length;
  const next = groupAmount(box.value);
  if (next === box.value) return;
  box.value = next;
  let at = 0;
  for (let seen = 0; at < next.length && seen < before; at++) if (/[\d.]/.test(next[at] ?? "")) seen++;
  box.setSelectionRange(at, at);
}
