import { AppError } from "@paysplit/contracts";
import { type Db, sql } from "@paysplit/db";
import type { Context } from "hono";
import type { Services } from "./services.js";

type Limit = { name: string; on: RegExp; max: number; seconds: number };

/**
 * How often one person may do something, on top of the daily limits for ID checks and test salaries. The first match
 * counts, and the last two catch everything else.
 */
const limits: Limit[] = [
  // Answers with the name on any bank account, so it could be used to fish for names.
  { name: "account-name", on: /^(POST|PUT) \/v1\/beneficiaries(\/|$)/, max: 30, seconds: 3600 },
  // Answers with a member's name, so it could be used to fish for names.
  { name: "page-visit", on: /^POST \/v1\/me\/page-visits$/, max: 120, seconds: 3600 },
  { name: "crash", on: /^POST \/v1\/me\/crashes$/, max: 20, seconds: 3600 },
  { name: "payment-pin", on: /^PUT \/v1\/payment-pin$/, max: 10, seconds: 3600 },
  { name: "recipient", on: /^GET \/v1\/transfer-recipients$/, max: 60, seconds: 3600 },
  { name: "transfer", on: /^POST \/v1\/transfers$/, max: 20, seconds: 3600 },
  { name: "test-salary", on: /^POST \/v1\/.*test-salaries$/, max: 5, seconds: 60 },
  // Six digits can be guessed with enough tries.
  {
    name: "two-factor",
    on: /^POST \/v1\/two-factor\/(confirm|verify|backup-codes|turn-off)$/,
    max: 10,
    seconds: 900,
  },
  // Each one is a paid call to a provider.
  { name: "identity", on: /^POST \/v1\/kyc\/identity$/, max: 5, seconds: 60 },
  { name: "face-check", on: /^POST \/v1\/kyc\/liveness/, max: 10, seconds: 60 },
  // Slow to make or to process.
  { name: "photo", on: /^PUT \/v1\/me\/avatar$/, max: 10, seconds: 60 },
  { name: "pdf", on: /^GET \/v1\/(statements|transactions\/[^/]+\/receipt)$/, max: 20, seconds: 60 },
  { name: "card-number", on: /^GET \/v1\/card\/number$/, max: 10, seconds: 60 },
  { name: "change", on: /^(POST|PUT|PATCH|DELETE) /, max: 60, seconds: 60 },
  { name: "read", on: /^GET /, max: 300, seconds: 60 },
];

/** Counts this request against its limit and refuses it when there were too many. `who` is a member, or an address. */
export async function checkLimit(services: Services, c: Context, who: string) {
  const limit = limits.find((l) => l.on.test(`${c.req.method} ${c.req.path}`));
  if (!limit) return;
  const { count, secondsLeft } = await services.countRequest(`${limit.name}:${who}`, limit.seconds);
  if (count <= limit.max) return;
  c.header("Retry-After", String(secondsLeft));
  const minutes = Math.ceil(secondsLeft / 60);
  throw new AppError("RATE_LIMITED", {
    message: `Too many tries. Please wait ${minutes === 1 ? "a minute" : `${minutes} minutes`} and try again.`,
  });
}

/** Kept in Postgres because the API runs as many short-lived copies that share no memory. */
export const createRequestCounter =
  (db: Db): Services["countRequest"] =>
  async (key, seconds) => {
    const over = sql`r.started_at <= now() - make_interval(secs => ${seconds})`;
    // One statement, so requests at the same moment are all counted.
    const { rows } = await db.execute<{ count: number; left: number }>(sql`
      insert into request_counts as r (key, count, started_at) values (${key}, 1, now())
      on conflict (key) do update set count = case when ${over} then 1 else r.count + 1 end,
        started_at = case when ${over} then now() else r.started_at end
      returning r.count, ceil(extract(epoch from r.started_at + make_interval(secs => ${seconds}) - now()))::int as left`);
    const row = rows[0];
    if (!row) throw new Error("request count returned no row");
    return { count: row.count, secondsLeft: Math.max(1, row.left) };
  };
