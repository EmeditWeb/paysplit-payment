import { notificationPreferencesFrom } from "@paysplit/contracts";
import {
  and,
  asc,
  beneficiaries,
  type Db,
  desc,
  eq,
  inArray,
  journalEntries,
  ledgerAccounts,
  lt,
  members,
  notifications,
  postings,
  providerEvents,
  salaryPayments,
  splitItems,
  splitRules,
  splitRuns,
  sql,
  staffNotifications,
  wallets,
} from "@paysplit/db";
import {
  accounts,
  bankTransferMinimum,
  displayBalance,
  entries,
  type JournalEntry,
  moveTransfer,
  planSplit,
  type RunItemStatus,
  runStatus,
  type SplitPlan,
} from "@paysplit/domain";
import { type EmailInput, queueEmail } from "./email.js";
import { type MoneyStore, NotEnoughMoney, type SplitPartRow, type TransactionRow } from "./services.js";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });
const show = (kobo: bigint) => naira.format(Number(kobo) / 100);

async function post(tx: Tx, entry: JournalEntry, link: { memberId: string; runId?: string }) {
  const [row] = await tx
    .insert(journalEntries)
    .values({ reference: entry.reference, kind: entry.kind, ...link })
    .returning({ id: journalEntries.id });
  if (!row) throw new Error("journal insert returned no row");
  await tx
    .insert(postings)
    .values(
      entry.postings.map((p) => ({ entryId: row.id, accountKey: p.account, amountKobo: p.amountKobo })),
    );
  return row.id;
}

/** Locks an account until the transaction ends, so two requests can't both spend the same balance. */
async function lockBalance(tx: Tx, key: string): Promise<bigint> {
  const [row] = await tx.select().from(ledgerAccounts).where(eq(ledgerAccounts.key, key)).for("update");
  return row ? displayBalance(key, row.netDebitKobo) : 0n;
}

/**
 * An in-app alert, plus an email when `email` is given. Both are written in the caller's transaction, so neither can
 * describe money that didn't move. The email has its own switch, so turning off salary alerts in the app doesn't stop it.
 */
async function notify(
  tx: Tx | Db,
  memberId: string,
  n: { kind: "salary" | "transfer" | "failed" | "account"; title: string; body: string; link: string },
  email?: Omit<EmailInput, "subject">,
) {
  if (email) await queueEmail(tx, memberId, { subject: n.title, ...email });
  if (n.kind === "salary" || n.kind === "transfer") {
    const [member] = await tx
      .select({ preferences: members.notificationPreferences })
      .from(members)
      .where(eq(members.id, memberId));
    if (!notificationPreferencesFrom(member?.preferences).salary) return;
  }
  await tx.insert(notifications).values({ memberId, ...n });
}

const latestPayment = async (tx: Tx | Db, memberId: string) => {
  const [row] = await tx
    .select()
    .from(salaryPayments)
    .where(eq(salaryPayments.memberId, memberId))
    .orderBy(desc(salaryPayments.receivedAt), desc(salaryPayments.createdAt))
    .limit(1);
  return row ?? null;
};

/** Every line already made from a salary, with its destination's name. */
const itemsOf = (tx: Tx | Db, salaryPaymentId: string) =>
  tx
    .select({ item: splitItems, walletName: wallets.name, beneficiaryName: beneficiaries.name })
    .from(splitItems)
    .innerJoin(splitRuns, eq(splitRuns.id, splitItems.runId))
    .leftJoin(wallets, eq(wallets.id, splitItems.walletId))
    .leftJoin(beneficiaries, eq(beneficiaries.id, splitItems.beneficiaryId))
    .where(eq(splitRuns.salaryPaymentId, salaryPaymentId))
    .orderBy(asc(splitItems.createdAt));
const counts = (status: string) => !["skipped", "failed", "reversed"].includes(status);

/**
 * Plans a split of the member's newest salary. Rules that already paid out of it are left out, so running again
 * only does what is still undone: a new rule, one that was skipped or paused, or a payout that failed.
 */
async function plan(
  tx: Tx | Db,
  memberId: string,
  salary: { id: string; amountKobo: bigint },
  availableKobo: bigint,
) {
  const done = new Set(
    (await itemsOf(tx, salary.id)).filter((r) => counts(r.item.status)).map((r) => r.item.ruleId),
  );
  const rows = await tx
    .select({ rule: splitRules, walletName: wallets.name, beneficiaryName: beneficiaries.name })
    .from(splitRules)
    .leftJoin(wallets, eq(wallets.id, splitRules.walletId))
    .leftJoin(beneficiaries, eq(beneficiaries.id, splitRules.beneficiaryId))
    .where(and(eq(splitRules.memberId, memberId), eq(splitRules.status, "active")));
  const open = rows.filter((r) => !done.has(r.rule.id));
  const names = new Map(open.map((r) => [r.rule.id, r.walletName ?? r.beneficiaryName ?? ""]));
  const result = planSplit({
    salaryKobo: salary.amountKobo,
    availableKobo,
    rules: open.map(({ rule }) => ({
      id: rule.id,
      destination: rule.walletId
        ? { type: "wallet", id: rule.walletId }
        : { type: "beneficiary", id: rule.beneficiaryId as string },
      allocation:
        rule.fixedKobo !== null ? { fixedKobo: rule.fixedKobo } : { basisPoints: rule.basisPoints as number },
      priority: rule.priority,
      createdAt: rule.createdAt,
    })),
  });
  return { result, names };
}

/** Writes a planned split: wallets are paid at once, payouts are reserved and queued for sending. */
async function saveRun(
  tx: Tx,
  o: {
    memberId: string;
    kind: "auto" | "manual";
    salary: { id: string; amountKobo: bigint };
    availableKobo: bigint;
    plan: SplitPlan;
  },
) {
  const lines = [
    ...o.plan.allocations.map((a) => ({
      ...a,
      status: (a.destination.type === "wallet" ? "allocated" : "queued") as RunItemStatus,
      skipReason: null,
    })),
    ...o.plan.skipped.map((s) => ({ ...s, status: "skipped" as RunItemStatus, skipReason: s.reason })),
  ];
  if (!lines.length) return;
  const [run] = await tx
    .insert(splitRuns)
    .values({
      memberId: o.memberId,
      kind: o.kind,
      salaryPaymentId: o.salary.id,
      salaryKobo: o.salary.amountKobo,
      availableKobo: o.availableKobo,
      allocatedKobo: o.plan.allocatedKobo,
      status: runStatus(lines.map((l) => l.status)),
    })
    .returning({ id: splitRuns.id });
  if (!run) throw new Error("split run insert returned no row");
  for (const line of lines) {
    const toWallet = line.destination.type === "wallet";
    const reference = `ps-${run.id.slice(0, 8)}-${line.ruleId}`;
    await tx.insert(splitItems).values({
      runId: run.id,
      ruleId: line.ruleId,
      walletId: toWallet ? line.destination.id : null,
      beneficiaryId: toWallet ? null : line.destination.id,
      amountKobo: line.amountKobo,
      status: line.status,
      skipReason: line.skipReason,
      transferReference: line.status === "queued" ? reference : null,
    });
    const entry = { userId: o.memberId, amountKobo: line.amountKobo };
    const link = { memberId: o.memberId, runId: run.id };
    if (line.status === "allocated")
      await post(
        tx,
        entries.allocateToWallet({
          ...entry,
          reference: `allocate:${reference}`,
          walletId: line.destination.id,
        }),
        link,
      );
    if (line.status === "queued")
      await post(tx, entries.reservePayout({ ...entry, reference: `reserve:${reference}` }), link);
  }
}

const splitMessage = (p: SplitPlan) => {
  const moved = p.allocations.length;
  const tooSmall = p.skipped.filter((s) => s.reason === "below_minimum").length;
  const skipped = p.skipped.length - tooSmall;
  const minimum = tooSmall ? ` ${tooSmall} skipped: ${bankTransferMinimum}` : "";
  if (!moved)
    return skipped
      ? `There wasn't enough to run your rules.${minimum}`
      : tooSmall
        ? `Nothing was split. ${bankTransferMinimum}`
        : "No active rules, so nothing was split.";
  return `${show(p.allocatedKobo)} split by ${moved} rule${moved > 1 ? "s" : ""}. ${show(p.remainderKobo)} is left.${
    skipped ? ` ${skipped} skipped because there wasn't enough.` : ""
  }${minimum}`;
};

/** Everything that came into or left a member's salary account, one row each, as the member sees it. */
const movements = (memberId: string) => sql`
  select p.id, 'salary' as type, coalesce(p.sender_name, 'Salary') as title, 'Salary' as category,
    p.amount_kobo as amount, 'successful' as status, p.created_at, 0 as seq,
    null::uuid as destination_id, null::bigint as from_salary, null::bigint as salary_amount
  from salary_payments p where p.member_id = ${memberId}
  union all
  -- A split takes from its salary first. Run Now can need more than that salary has left (a fixed amount, say), and
  -- the rest then comes from money already in the salary account. from_salary says how much was the salary's.
  select i.id, case when i.wallet_id is null then 'beneficiary' else 'wallet' end,
    coalesce(w.name, b.name), coalesce(w.category, b.category), -i.amount_kobo, i.status,
    i.created_at, 1, coalesce(i.wallet_id, i.beneficiary_id),
    case when i.status in ('failed', 'reversed') then null
      else greatest(0, least(i.amount_kobo, sp.amount_kobo - prior.taken)) end,
    sp.amount_kobo
  from split_items i join split_runs r on r.id = i.run_id
    join salary_payments sp on sp.id = r.salary_payment_id
    left join wallets w on w.id = i.wallet_id left join beneficiaries b on b.id = i.beneficiary_id
    cross join lateral (
      select coalesce(sum(j.amount_kobo), 0) as taken
      from split_items j join split_runs rj on rj.id = j.run_id
      where rj.salary_payment_id = r.salary_payment_id and j.status not in ('skipped', 'failed', 'reversed')
        and (j.created_at, j.id) < (i.created_at, i.id)
    ) prior
  where r.member_id = ${memberId} and i.status <> 'skipped'
  union all
  select e.id, 'wallet', 'From ' || w.name, w.category, l.amount_kobo, 'successful', e.created_at, 2, w.id,
    null, null
  from journal_entries e join postings l on l.entry_id = e.id and l.amount_kobo > 0
    join wallets w on l.account_key = 'wallet:' || w.id
  where e.member_id = ${memberId} and e.kind = 'wallet_to_salary'
  union all
  select e.id, 'transfer',
    case when mine.amount_kobo > 0 then 'To ' else 'From ' end || trim(m.first_name || ' ' || m.last_name),
    'Transfer', -mine.amount_kobo, 'successful', e.created_at, 3, null::uuid, null, null
  from postings mine join journal_entries e on e.id = mine.entry_id and e.kind = 'member_transfer'
    join postings other on other.entry_id = e.id and other.id <> mine.id
    join members m on other.account_key = 'salary:' || m.id
  where mine.account_key = ${`salary:${memberId}`}`;
type MovementRow = {
  id: string;
  type: TransactionRow["type"];
  title: string;
  category: string;
  amount: string;
  status: string;
  at: string;
  seq: number;
  from_salary?: string | null;
  salary_amount?: string | null;
};
const toTransactionRow = (r: MovementRow): TransactionRow => ({
  id: r.id,
  type: r.type,
  title: r.title,
  category: r.category,
  amountKobo: BigInt(r.amount),
  status: ["queued", "in_flight"].includes(r.status)
    ? "pending"
    : ["failed", "reversed"].includes(r.status)
      ? "failed"
      : "successful",
  createdAt: new Date(r.at),
  funding:
    r.from_salary != null && r.salary_amount != null
      ? { fromSalaryKobo: BigInt(r.from_salary), salaryKobo: BigInt(r.salary_amount) }
      : null,
});

/** The salary ledger. Each method is one transaction: either all of a movement is written, or none of it. */
export function createMoneyStore(db: Db): MoneyStore {
  const part = (type: "wallet" | "beneficiary", name: string, amountKobo: bigint): SplitPartRow => ({
    type,
    name,
    amountKobo,
  });

  return {
    async receiveSalary(p) {
      return db.transaction(async (tx) => {
        const [member] = await tx.select({ id: members.id }).from(members).where(eq(members.id, p.memberId));
        if (!member) return "unknown_member";
        // The unique provider reference makes a repeated webhook do nothing.
        const [salary] = await tx.insert(salaryPayments).values(p).onConflictDoNothing().returning();
        if (!salary) return "already_received";
        const key = accounts.salary(p.memberId);
        await tx
          .insert(ledgerAccounts)
          .values({ key, kind: "salary", memberId: p.memberId })
          .onConflictDoNothing();
        await lockBalance(tx, key);
        await post(
          tx,
          entries.salaryReceived({
            reference: `salary:${salary.id}`,
            userId: p.memberId,
            amountKobo: salary.amountKobo,
          }),
          { memberId: p.memberId },
        );
        const { result } = await plan(tx, p.memberId, salary, salary.amountKobo);
        await saveRun(tx, {
          memberId: p.memberId,
          kind: "auto",
          salary,
          availableKobo: salary.amountKobo,
          plan: result,
        });
        await notify(
          tx,
          p.memberId,
          {
            kind: "salary",
            title: `Salary received: ${show(salary.amountKobo)}`,
            body: splitMessage(result),
            link: `/transactions/${salary.id}`,
          },
          {
            key: `salary:${salary.id}`,
            body: `Your salary of ${show(salary.amountKobo)} arrived and was split.\n${splitMessage(result)}`,
            link: "/transactions",
            follows: "email",
          },
        );
        return "received";
      });
    },

    async runNow(memberId) {
      return db.transaction(async (tx) => {
        const availableKobo = await lockBalance(tx, accounts.salary(memberId));
        const salary = await latestPayment(tx, memberId);
        if (!salary || availableKobo <= 0n) return false;
        const { result } = await plan(tx, memberId, salary, availableKobo);
        if (!result.allocations.length) return false;
        await saveRun(tx, { memberId, kind: "manual", salary, availableKobo, plan: result });
        await notify(tx, memberId, {
          kind: "transfer",
          title: "Split run finished",
          body: splitMessage(result),
          link: "/transactions",
        });
        return true;
      });
    },

    async salariesSince(memberId, since) {
      const [row] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(salaryPayments)
        .where(and(eq(salaryPayments.memberId, memberId), sql`${salaryPayments.createdAt} >= ${since}`));
      return row?.n ?? 0;
    },

    async paydayMembers() {
      const { rows } = await db.execute<{ id: string; email: string; payday: number; expected: string }>(sql`
        select m.id, m.email, m.payday, m.expected_salary_kobo::text as expected
        from members m join salary_accounts a on a.member_id = m.id
        where m.kyc_status = 'approved' and m.closed_at is null and m.payday is not null
          and m.expected_salary_kobo is not null`);
      return rows.map((r) => ({
        id: r.id,
        email: r.email,
        payday: r.payday,
        expectedSalaryKobo: BigInt(r.expected),
      }));
    },

    async monthTotals(from, to) {
      const { rows } = await db.execute<{
        member_id: string;
        received: string;
        wallets: string;
        banks: string;
        failed: number;
      }>(sql`
        with received as (
          select member_id, sum(amount_kobo) as kobo from salary_payments
          where received_at >= ${from} and received_at < ${to} group by member_id),
        items as (
          select r.member_id,
            coalesce(sum(i.amount_kobo) filter (where i.wallet_id is not null and i.status = 'allocated'), 0) as wallets,
            coalesce(sum(i.amount_kobo) filter (where i.beneficiary_id is not null and i.status = 'succeeded'), 0) as banks,
            count(*) filter (where i.status in ('failed', 'reversed'))::int as failed
          from split_items i join split_runs r on r.id = i.run_id
          where r.created_at >= ${from} and r.created_at < ${to} group by r.member_id)
        select coalesce(received.member_id, items.member_id) as member_id,
          coalesce(received.kobo, 0)::text as received, coalesce(items.wallets, 0)::text as wallets,
          coalesce(items.banks, 0)::text as banks, coalesce(items.failed, 0) as failed
        from received full join items on items.member_id = received.member_id`);
      return rows.map((r) => ({
        memberId: r.member_id,
        receivedKobo: BigInt(r.received),
        walletsKobo: BigInt(r.wallets),
        banksKobo: BigInt(r.banks),
        failed: r.failed,
      }));
    },

    async brokenAccounts() {
      const { rows } = await db.execute<{ key: string }>(sql`
        select a.key from ledger_accounts a left join postings p on p.account_key = a.key
        group by a.key having a.net_debit_kobo <> coalesce(sum(p.amount_kobo), 0)`);
      return rows.map((r) => r.key);
    },

    async openPayouts({ memberId, untouchedSince }) {
      const rows = await db
        .select({ item: splitItems, to: beneficiaries })
        .from(splitItems)
        .innerJoin(beneficiaries, eq(beneficiaries.id, splitItems.beneficiaryId))
        .where(
          and(
            sql`${splitItems.status} in ('queued', 'in_flight')`,
            memberId ? eq(beneficiaries.memberId, memberId) : undefined,
            untouchedSince ? lt(splitItems.updatedAt, untouchedSince) : undefined,
          ),
        )
        .orderBy(asc(splitItems.createdAt))
        .limit(100);
      return rows.map(({ item, to }) => ({
        reference: item.transferReference as string,
        status: item.status as "queued" | "in_flight",
        memberId: to.memberId,
        amountKobo: item.amountKobo,
        bankCode: to.bankCode,
        accountNumber: to.accountNumber,
        narration: to.narration ?? "PaySplit",
      }));
    },

    async claimPayout(reference, provider) {
      // Only one request can turn queued into in_flight, so only one sends it.
      const claimed = await db
        .update(splitItems)
        .set({
          status: "in_flight",
          provider,
          attempts: sql`${splitItems.attempts} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(splitItems.transferReference, reference), eq(splitItems.status, "queued")))
        .returning({ id: splitItems.id });
      return claimed.length > 0;
    },

    async settlePayout(reference, result) {
      return db.transaction(async (tx) => {
        const [found] = await tx
          .select({
            item: splitItems,
            run: splitRuns,
            name: beneficiaries.name,
            bankName: beneficiaries.bankName,
            accountNumber: beneficiaries.accountNumber,
          })
          .from(splitItems)
          .innerJoin(splitRuns, eq(splitRuns.id, splitItems.runId))
          .innerJoin(beneficiaries, eq(beneficiaries.id, splitItems.beneficiaryId))
          .where(eq(splitItems.transferReference, reference))
          .for("update", { of: [splitItems, splitRuns] });
        if (!found) return null;
        const { item, run, name } = found;
        const account = `${found.bankName}, account ending ${found.accountNumber.slice(-4)}`;
        // Already settled: the same answer arriving twice changes nothing.
        if (item.status !== "in_flight") return null;
        const memberId = run.memberId;
        const link = { memberId, runId: run.id };
        moveTransfer("in_flight", result.status);
        if (result.status === "succeeded") {
          // Shared accounts are always locked in this order (held at the provider, then in flight), as an incoming
          // salary does, so the two can't end up waiting for each other.
          await lockBalance(tx, accounts.providerClearing);
          await post(
            tx,
            entries.settlePayout({ reference: `settle:${reference}`, amountKobo: item.amountKobo }),
            link,
          );
          await notify(
            tx,
            memberId,
            {
              kind: "transfer",
              title: `${show(item.amountKobo)} sent to ${name}`,
              body: "The bank transfer was successful.",
              link: `/transactions/${item.id}`,
            },
            {
              key: `payout-sent:${reference}`,
              body: `${show(item.amountKobo)} reached ${name} (${account}). Your receipt is in PaySplit.`,
              link: "/transactions",
              follows: "email",
            },
          );
        } else {
          await lockBalance(tx, accounts.salary(memberId));
          await post(
            tx,
            entries.reversePayout({
              reference: `reverse:${reference}`,
              userId: memberId,
              amountKobo: item.amountKobo,
            }),
            link,
          );
          await notify(
            tx,
            memberId,
            {
              kind: "failed",
              title: `Transfer to ${name} failed`,
              body: `${show(item.amountKobo)} is back in your salary account. You can run the split again.`,
              link: `/transactions/${item.id}`,
            },
            {
              key: `payout-failed:${reference}`,
              body: `The bank transfer of ${show(item.amountKobo)} to ${name} (${account}) failed. The money is back in your salary account, and you can run the split again.`,
              link: "/transactions",
              follows: "always",
            },
          );
          // Saved with the refund, so staff hear about every failure that happened, and only those.
          await tx.insert(staffNotifications).values({
            kind: "payout_failed",
            memberId,
            title: `A transfer to ${name} failed`,
            body: `${show(item.amountKobo)} went back to the member's salary account.`,
          });
        }
        await tx
          .update(splitItems)
          .set({
            // A failed payout is reversed in this same transaction, so "failed" on its own is never stored.
            status: result.status === "succeeded" ? "succeeded" : "reversed",
            providerTransferId: result.providerTransferId,
            failureReason: result.failureReason,
            updatedAt: new Date(),
          })
          .where(eq(splitItems.id, item.id));
        const all = await tx
          .select({ s: splitItems.status })
          .from(splitItems)
          .where(eq(splitItems.runId, run.id));
        await tx
          .update(splitRuns)
          .set({ status: runStatus(all.map((r) => r.s)), updatedAt: new Date() })
          .where(eq(splitRuns.id, run.id));
        return { memberId };
      });
    },

    async moveToSalary(memberId, { walletId, amountKobo, key }) {
      return db.transaction(async (tx) => {
        const [wallet] = await tx
          .select()
          .from(wallets)
          .where(and(eq(wallets.id, walletId), eq(wallets.memberId, memberId)));
        if (!wallet) return false;
        const balance = await lockBalance(tx, accounts.wallet(walletId));
        const reference = `move:${memberId}:${key}`;
        const [repeat] = await tx
          .select({ id: journalEntries.id })
          .from(journalEntries)
          .where(eq(journalEntries.reference, reference));
        if (repeat) return true;
        if (amountKobo > balance) throw new NotEnoughMoney();
        await post(tx, entries.walletToSalary({ reference, userId: memberId, walletId, amountKobo }), {
          memberId,
        });
        await notify(tx, memberId, {
          kind: "transfer",
          title: `${show(amountKobo)} moved from ${wallet.name}`,
          body: "It's back in your salary account.",
          link: `/destinations/wallets/${walletId}`,
        });
        return true;
      });
    },

    async findRecipient(to) {
      const wanted = to.trim().replace(/^@/, "").toLowerCase();
      // Both columns have unique indexes, so this is a lookup, never a scan.
      const [row] = await db
        .select({
          id: members.id,
          firstName: members.firstName,
          lastName: members.lastName,
          username: members.username,
          accountId: members.accountId,
        })
        .from(members)
        .where(
          and(
            /^\d+$/.test(wanted) ? eq(members.accountId, wanted) : eq(members.username, wanted),
            eq(members.kycStatus, "approved"),
            sql`${members.closedAt} is null`,
          ),
        );
      return row ?? null;
    },

    async sendToMember(fromId, { toId, amountKobo, key }) {
      return db.transaction(async (tx) => {
        const reference = `send:${fromId}:${key}`;
        const [repeat] = await tx
          .select({ id: journalEntries.id })
          .from(journalEntries)
          .where(eq(journalEntries.reference, reference));
        if (repeat) return "repeat" as const;
        const [from, to] = [accounts.salary(fromId), accounts.salary(toId)];
        await tx
          .insert(ledgerAccounts)
          .values({ key: to, kind: "salary", memberId: toId })
          .onConflictDoNothing();
        // Locked in the same order every time, so two members sending to each other at once can't deadlock.
        const balances = new Map<string, bigint>();
        for (const k of [from, to].sort()) balances.set(k, await lockBalance(tx, k));
        if (amountKobo > (balances.get(from) ?? 0n)) throw new NotEnoughMoney();
        const entryId = await post(tx, entries.memberTransfer({ reference, fromId, toId, amountKobo }), {
          memberId: fromId,
        });
        const names = await tx
          .select({ id: members.id, firstName: members.firstName, lastName: members.lastName })
          .from(members)
          .where(inArray(members.id, [fromId, toId]));
        const name = (id: string) => {
          const m = names.find((n) => n.id === id);
          return m ? `${m.firstName} ${m.lastName}`.trim() : "a PaySplit member";
        };
        await notify(
          tx,
          fromId,
          {
            kind: "transfer",
            title: `${show(amountKobo)} sent to ${name(toId)}`,
            body: "It left your salary account.",
            link: `/transactions/${entryId}`,
          },
          {
            key: `member-sent:${reference}`,
            body: `You sent ${show(amountKobo)} to ${name(toId)} on PaySplit. It left your salary account, and your receipt is in PaySplit.`,
            link: "/transactions",
            follows: "email",
          },
        );
        await notify(
          tx,
          toId,
          {
            kind: "transfer",
            title: `${show(amountKobo)} from ${name(fromId)}`,
            body: "It's in your salary account.",
            link: `/transactions/${entryId}`,
          },
          {
            key: `member-received:${reference}`,
            body: `${name(fromId)} sent you ${show(amountKobo)} on PaySplit. It's in your salary account.`,
            link: "/transactions",
            follows: "email",
          },
        );
        return "sent" as const;
      });
    },

    async summary(memberId) {
      const [account] = await db
        .select()
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.key, accounts.salary(memberId)));
      const balanceKobo = account ? displayBalance(account.key, account.netDebitKobo) : 0n;
      const salary = await latestPayment(db, memberId);
      if (!salary)
        return {
          balanceKobo,
          receivedKobo: 0n,
          distributedKobo: 0n,
          latest: null,
          cashFlow: [],
          runNow: [],
          tooSmall: [],
        };
      const totals = await db.execute<{ received: string; distributed: string }>(sql`
        select (select coalesce(sum(amount_kobo), 0) from salary_payments where member_id = ${memberId})::text as received,
          (select coalesce(sum(i.amount_kobo), 0) from split_items i join split_runs r on r.id = i.run_id
            where r.member_id = ${memberId} and i.status in ('allocated', 'succeeded'))::text as distributed`);
      const lines = (await itemsOf(db, salary.id)).filter((r) => counts(r.item.status));
      const open = await plan(db, memberId, salary, balanceKobo > 0n ? balanceKobo : 0n);
      const { rows } = await db.execute<{ month: string; wallet: string; beneficiary: string }>(sql`
        select to_char(m, 'YYYY-MM-DD') as month,
          coalesce(sum(i.amount_kobo) filter (where i.wallet_id is not null), 0)::text as wallet,
          coalesce(sum(i.amount_kobo) filter (where i.beneficiary_id is not null), 0)::text as beneficiary
        from generate_series(
          date_trunc('month', now() at time zone 'Africa/Lagos') - interval '5 months',
          date_trunc('month', now() at time zone 'Africa/Lagos'), interval '1 month') m
        left join (
          select i.* from split_items i join split_runs r on r.id = i.run_id
          where r.member_id = ${memberId} and i.status in ('allocated', 'succeeded')
        ) i on date_trunc('month', i.created_at at time zone 'Africa/Lagos') = m
        group by m order by m`);
      return {
        balanceKobo,
        receivedKobo: BigInt(totals.rows[0]?.received ?? 0),
        distributedKobo: BigInt(totals.rows[0]?.distributed ?? 0),
        latest: {
          salaryKobo: salary.amountKobo,
          receivedAt: salary.receivedAt,
          parts: lines.map((r) =>
            part(
              r.item.walletId ? "wallet" : "beneficiary",
              r.walletName ?? r.beneficiaryName ?? "",
              r.item.amountKobo,
            ),
          ),
        },
        cashFlow: rows.map((r) => ({
          month: r.month,
          walletKobo: BigInt(r.wallet),
          beneficiaryKobo: BigInt(r.beneficiary),
        })),
        runNow: open.result.allocations.map((a) =>
          part(a.destination.type, open.names.get(a.ruleId) ?? "", a.amountKobo),
        ),
        tooSmall: open.result.skipped
          .filter((s) => s.reason === "below_minimum")
          .map((s) => open.names.get(s.ruleId) ?? ""),
      };
    },

    async transactions(memberId, q) {
      const [at, seq, id] = q.cursor ?? [];
      const { rows } = await db.execute<MovementRow>(sql`
        select id, type, title, category, amount::text, status, created_at::text as at, seq,
          from_salary::text, salary_amount::text from (
          ${movements(memberId)}
        ) t
        where ${q.id ? sql`id = ${q.id}` : sql`true`}
          and ${q.type ? sql`type = ${q.type}` : sql`true`}
          and ${q.destinationId ? sql`destination_id = ${q.destinationId}` : sql`true`}
          and ${
            q.search
              ? sql`strpos(lower(title || ' ' || category || ' ps-' || left(id::text, 8)), lower(${q.search})) > 0`
              : sql`true`
          }
          and ${q.since ? sql`created_at >= ${q.since.toISOString()}::timestamptz` : sql`true`}
          and ${q.before ? sql`created_at < ${q.before.toISOString()}::timestamptz` : sql`true`}
          and ${at ? sql`(created_at, seq, id) < (${at}::timestamptz, ${seq}::int, ${id}::uuid)` : sql`true`}
        order by created_at desc, seq desc, id desc limit ${q.limit + 1}`);
      const page = rows.slice(0, q.limit);
      const last = page.at(-1);
      return {
        rows: page.map(toTransactionRow),
        next: rows.length > q.limit && last ? [last.at, String(last.seq), last.id] : null,
      };
    },

    async statement(memberId, { since, before, limit }) {
      const start = sql`${since.toISOString()}::timestamptz`;
      const [opening, { rows }] = await Promise.all([
        // A payout leaves the account as soon as it is queued, and comes back if it fails.
        db.execute<{ kobo: string }>(sql`
          select coalesce(sum(amount) filter (where status not in ('failed', 'reversed')), 0)::text as kobo
          from (${movements(memberId)}) t where created_at < ${start}`),
        db.execute<MovementRow>(sql`
          select id, type, title, category, amount::text, status, created_at::text as at, seq
          from (${movements(memberId)}) t
          where created_at >= ${start} and created_at < ${before.toISOString()}::timestamptz
          order by created_at, seq, id limit ${limit}`),
      ]);
      return { openingKobo: BigInt(opening.rows[0]?.kobo ?? 0), rows: rows.map(toTransactionRow) };
    },

    async notify(memberId, n) {
      await notify(db, memberId, n);
    },

    async notifications(memberId) {
      return db
        .select()
        .from(notifications)
        .where(eq(notifications.memberId, memberId))
        .orderBy(desc(notifications.createdAt))
        .limit(50);
    },

    async markRead(memberId, id) {
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.memberId, memberId), eq(notifications.id, id)));
    },

    async markReadUpTo(memberId, id) {
      const newest = db
        .select({ createdAt: notifications.createdAt })
        .from(notifications)
        .where(and(eq(notifications.memberId, memberId), eq(notifications.id, id)));
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(notifications.memberId, memberId),
            sql`${notifications.readAt} is null`,
            sql`${notifications.createdAt} <= (${newest})`,
          ),
        );
    },

    async recordEvent(event) {
      await db.insert(providerEvents).values(event).onConflictDoNothing();
      const [row] = await db
        .select({ processedAt: providerEvents.processedAt })
        .from(providerEvents)
        .where(and(eq(providerEvents.provider, event.provider), eq(providerEvents.eventId, event.eventId)));
      return row?.processedAt ? "done" : "new";
    },

    async finishEvent({ provider, eventId }) {
      await db
        .update(providerEvents)
        .set({ processedAt: new Date() })
        .where(and(eq(providerEvents.provider, provider), eq(providerEvents.eventId, eventId)));
    },
  };
}
