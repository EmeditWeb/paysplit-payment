import { Pool, type PoolClient } from "@neondatabase/serverless";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// Runs against the migrated database inside one transaction that is always rolled back, so it leaves nothing behind.
// Skipped when DATABASE_URL is not set (for example in CI without database access).
const url = process.env.DATABASE_URL;

describe.skipIf(!url)("ledger guarantees in Postgres", () => {
  let pool: Pool;
  let c: PoolClient;
  const member = `test_${Date.now()}`;

  const entry = async (reference: string, lines: [string, number][]) => {
    const { rows } = await c.query(
      "insert into journal_entries (reference, kind) values ($1, 'settle_payout') returning id",
      [reference],
    );
    for (const [account, amount] of lines)
      await c.query("insert into postings (entry_id, account_key, amount_kobo) values ($1, $2, $3)", [
        rows[0].id,
        account,
        amount,
      ]);
    await c.query("set constraints all immediate");
  };
  const refused = async (work: () => Promise<unknown>) => {
    await c.query("savepoint s");
    try {
      await work();
      return "accepted";
    } catch (e) {
      return (e as Error).message;
    } finally {
      await c.query("rollback to savepoint s");
      await c.query("set constraints all deferred");
    }
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    c = await pool.connect();
    await c.query("begin");
    await c.query(
      "insert into members (id, email, first_name, last_name) values ($1, 't@example.com', 'T', 'Est')",
      [member],
    );
    await c.query("insert into ledger_accounts (key, kind, member_id) values ($1, 'salary', $2)", [
      `salary:${member}`,
      member,
    ]);
  });
  beforeEach(() => c.query("set constraints all deferred"));
  afterAll(async () => {
    await c?.query("rollback");
    c?.release();
    await pool?.end();
  });

  it("accepts a balanced entry and moves the cached balances with it", async () => {
    const before = await c.query(
      "select net_debit_kobo from ledger_accounts where key = 'system:provider_clearing'",
    );
    await entry(`${member}:in`, [
      ["system:provider_clearing", 5000],
      [`salary:${member}`, -5000],
    ]);
    const { rows } = await c.query(
      "select key, net_debit_kobo from ledger_accounts where key in ($1, 'system:provider_clearing')",
      [`salary:${member}`],
    );
    const balance = Object.fromEntries(rows.map((r) => [r.key, BigInt(r.net_debit_kobo)]));
    expect(balance[`salary:${member}`]).toBe(-5000n);
    expect(balance["system:provider_clearing"]).toBe(BigInt(before.rows[0].net_debit_kobo) + 5000n);
  });

  it("refuses an entry that does not balance", async () => {
    expect(
      await refused(() =>
        entry(`${member}:bad`, [
          ["system:provider_clearing", 100],
          [`salary:${member}`, -99],
        ]),
      ),
    ).toMatch(/does not balance/);
  });

  it("refuses an entry with only one posting", async () => {
    expect(await refused(() => entry(`${member}:one`, [[`salary:${member}`, 100]]))).toMatch(
      /does not balance/,
    );
  });

  it("never lets a posting or entry change or disappear", async () => {
    for (const q of [
      "update postings set amount_kobo = 1",
      "delete from postings",
      "delete from journal_entries",
      "truncate postings cascade",
    ])
      expect(await refused(() => c.query(q))).toMatch(/append-only/);
  });

  it("refuses a second entry with the same reference", async () => {
    expect(
      await refused(() =>
        entry(`${member}:in`, [
          ["system:provider_clearing", 1],
          [`salary:${member}`, -1],
        ]),
      ),
    ).toMatch(/duplicate key/);
  });

  it("allows only one automatic split per salary payment", async () => {
    const { rows } = await c.query(
      "insert into salary_payments (member_id, provider, provider_reference, amount_kobo, received_at) values ($1, 'simulated', $2, 100, now()) returning id",
      [member, `${member}:pay`],
    );
    const run = () =>
      c.query(
        "insert into split_runs (member_id, kind, salary_payment_id, salary_kobo, available_kobo, allocated_kobo, status) values ($1, 'auto', $2, 100, 100, 0, 'successful')",
        [member, rows[0].id],
      );
    await run();
    expect(await refused(run)).toMatch(/split_runs_one_auto_per_payment/);
  });

  it("refuses a rule with both a fixed amount and a percentage", async () => {
    const { rows } = await c.query(
      "insert into wallets (member_id, name, category) values ($1, 'Rent', 'housing') returning id",
      [member],
    );
    expect(
      await refused(() =>
        c.query(
          "insert into split_rules (member_id, wallet_id, name, fixed_kobo, basis_points, priority) values ($1, $2, 'Rent', 100, 100, 1)",
          [member, rows[0].id],
        ),
      ),
    ).toMatch(/split_rules_one_amount/);
  });
});
