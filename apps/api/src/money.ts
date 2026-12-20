import {
  AppError,
  type MoneySummary,
  type NotificationView,
  type TransactionView,
} from "@paysplit/contracts";
import type { Notification } from "@paysplit/db";
import {
  bankTransferMinimum,
  isPayday,
  lagosMonthStart,
  lagosToday,
  minBankTransferKobo,
  type PayIn,
} from "@paysplit/domain";
import { logActivity } from "./activity.js";
import { sendEmails } from "./email.js";
import type { Logger } from "./logger.js";
import {
  type ClerkMember,
  NotEnoughMoney,
  type OpenPayout,
  type Services,
  type SplitPartRow,
  type TransactionRow,
} from "./services.js";

const ngn = (kobo: bigint) => ({ amountMinor: Number(kobo), currency: "NGN" as const });
const pageSize = 20;
/** Keeps one statement to a size that is quick to make. */
const statementLimit = 2_000;
/** Midnight in Nigeria, which keeps one time all year. `plus` counts days on from it. */
const lagosDay = (day: string, plus = 0) => new Date(Date.parse(`${day}T00:00:00+01:00`) + plus * 86_400_000);
/** Enough to try everything out, and it keeps one person from filling the provider's test account. */
export const testSalariesPerDay = 10;

/**
 * Our own reference on every pay-in says whose it is: `ps-acct-<member>` for a salary account, `ps-test-<member>-<id>`
 * for a test salary. Flutterwave returns it when we look the payment up, so it can't be forged by a webhook.
 */
const memberOf = (reference: string) => /^ps-(?:acct|test)-(user_[A-Za-z0-9]+)(?:-|$)/.exec(reference)?.[1];

const part = (p: SplitPartRow, ofKobo: bigint) => ({
  type: p.type,
  name: p.name,
  money: ngn(p.amountKobo),
  basisPoints: ofKobo > 0n ? Number((p.amountKobo * 10_000n) / ofKobo) : 0,
});
const total = (parts: SplitPartRow[]) => parts.reduce((sum, p) => sum + p.amountKobo, 0n);

/** Where a split's money came from, so a Run Now that took more than the salary had left adds up. */
function fundingNote(t: TransactionRow) {
  if (!t.funding) return null;
  const amount = -t.amountKobo;
  const { fromSalaryKobo, salaryKobo } = t.funding;
  const earlier = amount - fromSalaryKobo;
  if (earlier <= 0n) return `All of it came from your ${nairaText(salaryKobo)} salary.`;
  if (fromSalaryKobo <= 0n)
    return `Your ${nairaText(salaryKobo)} salary was already fully split, so all of it came from your account balance.`;
  return `${nairaText(fromSalaryKobo)} came from what was left of your ${nairaText(salaryKobo)} salary, and ${nairaText(earlier)} from your account balance.`;
}
/** Only bank transfers fail. Ones under the minimum can't be sent any more, but older receipts still explain it. */
const failedNote = (t: TransactionRow) =>
  -t.amountKobo < minBankTransferKobo
    ? `${bankTransferMinimum} The money is back in your salary account.`
    : "The bank transfer didn't go through. The money is back in your salary account.";
const describe = (t: TransactionRow) => ({
  reference: `PS-${t.id.slice(0, 8).toUpperCase()}`,
  reason: t.status === "failed" ? failedNote(t) : fundingNote(t),
});
const transactionView = (t: TransactionRow): TransactionView => ({
  id: t.id,
  ...describe(t),
  type: t.type,
  title: t.title,
  category: t.category,
  money: ngn(t.amountKobo),
  status: t.status,
  createdAt: t.createdAt.toISOString(),
});
const notificationView = (n: Notification): NotificationView => ({
  id: n.id,
  kind: n.kind,
  title: n.title,
  body: n.body,
  link: n.link,
  read: n.readAt !== null,
  createdAt: n.createdAt.toISOString(),
});

/** Salaries in, splits, payouts and what the member sees of them. */
/** The most one member can send another in one go. */
const maxTransferKobo = 100_000_000n;

const nairaText = (kobo: bigint) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(Number(kobo) / 100);

export function createMoney(
  s: Services,
  log: Pick<Logger, "info" | "warn" | "error">,
  opts: { now?: () => Date; wait?: (ms: number) => Promise<void> } = {},
) {
  const now = opts.now ?? (() => new Date());
  const wait = opts.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  /** Goes on after the answer was sent, so nobody waits for it. */
  const later = (what: string, work: Promise<unknown>) =>
    s.background(work.catch((err: unknown) => log.error({ err }, `${what}: failed after the answer`)));

  /**
   * Tells the member's open pages to reload, and sends any emails the change queued. A missed message only means a
   * later refresh, and an unsent email is retried, so it never throws.
   */
  const changed = (memberId: string) =>
    s.realtime
      .publish(memberId)
      .catch(() => log.warn({ memberId }, "realtime: publish failed"))
      // Emails go out after the answer: a slow mail server must never hold up the member's screen.
      .finally(() => s.background(sendEmails(s, memberId, log)));

  async function check(reference: string) {
    const found = await s.payments.findPayout(reference);
    if (!found || found.status === "in_flight") return found;
    const settled = await s.money.settlePayout(reference, { ...found, status: found.status });
    if (settled) await changed(settled.memberId);
    return found;
  }

  /** Sends everything queued for a member. An unclear answer leaves the payout in flight; `reconcile` settles it. */
  async function sendPayouts(memberId: string) {
    const send = async (p: OpenPayout) => {
      if (p.status !== "queued" || !(await s.money.claimPayout(p.reference, s.payments.name))) return;
      try {
        const result = await s.payments.sendPayout(p);
        if (result.status !== "in_flight")
          await s.money.settlePayout(p.reference, { ...result, status: result.status });
      } catch {
        log.warn({ reference: p.reference }, "payout: no clear answer, will check again");
      }
    };
    const open = await s.money.openPayouts({ memberId });
    await Promise.all(open.map(send));
    if (open.length) await changed(memberId);
  }

  /** Credits a confirmed pay-in, splits it and starts the payouts. Safe to call again for the same payment. */
  async function receive(payIn: PayIn) {
    const memberId = memberOf(payIn.reference);
    if (!memberId) {
      log.warn({ providerReference: payIn.providerReference }, "pay-in: not for a PaySplit member");
      return;
    }
    // A real salary must arrive through the salary account PaySplit opened for this member with this provider, not
    // just carry a reference that names them.
    if (payIn.reference.startsWith("ps-acct-")) {
      const { account } = await s.kyc.state(memberId);
      if (!account || account.provider !== s.payments.name) {
        log.warn({ providerReference: payIn.providerReference }, "pay-in: member has no salary account here");
        logActivity(s, {
          category: "system",
          level: "warning",
          action: "webhook_refused",
          memberId: null,
          detail: "A salary payment named a member without a salary account here, so it wasn't credited",
        });
        return;
      }
    }
    const outcome = await s.money.receiveSalary({
      memberId,
      provider: s.payments.name,
      providerReference: payIn.providerReference,
      amountKobo: payIn.amountKobo,
      // Flutterwave's test payments come from a made-up person.
      senderName: payIn.reference.startsWith("ps-test-") ? "Flutterwave test" : payIn.senderName,
      receivedAt: payIn.receivedAt,
    });
    log.info({ memberId, outcome }, "pay-in: processed");
    if (outcome === "unknown_member") return;
    // The member sees the money arrive before the bank transfers are done.
    if (outcome === "received") {
      logActivity(s, {
        category: "activity",
        action: "salary_received",
        memberId,
        detail: `${nairaText(payIn.amountKobo)} from ${payIn.reference.startsWith("ps-test-") ? "a test salary" : (payIn.senderName ?? "the employer")}. The rules ran on it.`,
      });
      await changed(memberId);
    }
    // Also after "already_received", in case the first attempt stopped before its payouts were sent.
    await sendPayouts(memberId);
  }

  /**
   * Finishes payouts that stopped half way: sends what was never sent, and asks the provider about the rest. A
   * payout the provider has never seen is sent again under the same reference, which it refuses to pay twice.
   */
  async function reconcile(olderThanMs: number, memberId?: string) {
    const open = await s.money.openPayouts({
      memberId,
      untouchedSince: new Date(now().getTime() - olderThanMs),
    });
    for (const p of open) {
      try {
        if (p.status === "queued") await sendPayouts(p.memberId);
        else if (!(await check(p.reference))) await s.payments.sendPayout(p);
      } catch (err) {
        log.error({ reference: p.reference, err }, "reconcile: payout still open");
      }
    }
    return open.length;
  }

  async function owner(member: ClerkMember) {
    const [{ accountId }, { account }] = await Promise.all([
      s.accounts.ensure(member),
      s.kyc.state(member.id),
    ]);
    return {
      name: `${member.firstName} ${member.lastName}`.trim(),
      accountId,
      account,
      testMode: s.testAccount !== null,
    };
  }

  /**
   * Starts a test salary in Flutterwave's test mode. The function it returns waits for it to be confirmed and splits it.
   * If that takes too long the webhook finishes the job.
   */
  async function startTestSalary(member: { id: string; email: string }, amountKobo: bigint) {
    if (!s.payments.startTestPayIn) throw new AppError("NOT_FOUND");
    if (
      (await s.money.salariesSince(member.id, new Date(now().getTime() - 86_400_000))) >= testSalariesPerDay
    )
      throw new AppError("RATE_LIMITED", {
        message: "That's enough test salaries for today. Try again tomorrow.",
      });
    const reference = `ps-test-${member.id}-${crypto.randomUUID().slice(0, 8)}`;
    await s.payments.startTestPayIn({ reference, email: member.email, amountKobo });
    return async () => {
      for (const ms of [2000, 2000, 2000, 3000, 4000, 6000, 8000, 10_000]) {
        await wait(ms);
        const payIn = await s.payments.findPayIn({ reference }).catch(() => null);
        if (payIn) {
          await receive(payIn);
          return { status: "arrived" as const };
        }
      }
      return { status: "on_its_way" as const };
    };
  }

  /** Test mode only: the salaries the test employer sends today. Never in live mode, where real employers pay. */
  /**
   * The daily emails: a reminder the day before a member's payday (unless this month's salary already came), and on
   * the 1st, last month's summary. Each has a key per member and day or month, so a second run sends nothing new.
   */
  async function remindersAndSummaries() {
    const today = now();
    const tomorrow = new Date(today.getTime() + 86_400_000);
    let queued = 0;
    for (const m of await s.money.paydayMembers()) {
      if (!isPayday(m.payday, tomorrow)) continue;
      if ((await s.money.salariesSince(m.id, lagosMonthStart(tomorrow))) > 0) continue;
      await s.email
        .queue(m.id, {
          key: `payday-reminder:${m.id}:${lagosToday(tomorrow).toISOString().slice(0, 10)}`,
          subject: "Your salary is expected tomorrow",
          body: `Your salary of about ${nairaText(m.expectedSalaryKobo)} is expected tomorrow. When it arrives, PaySplit splits it by your active rules straight away.\nWant to change anything first? Check your rules today.`,
          link: "/split-rules",
          follows: "email",
        })
        .then(() => queued++)
        .catch((err: unknown) => log.warn({ memberId: m.id, err }, "payday reminder not queued"));
    }
    const monthStart = lagosMonthStart(today);
    if (lagosToday(today).getTime() === monthStart.getTime()) {
      const lastMonth = lagosMonthStart(new Date(monthStart.getTime() - 86_400_000));
      const name = lastMonth.toLocaleString("en-NG", {
        month: "long",
        year: "numeric",
        timeZone: "Africa/Lagos",
      });
      for (const t of await s.money.monthTotals(lastMonth, monthStart)) {
        const lines = [
          `Here's your PaySplit summary for ${name}.`,
          `Salary received: ${nairaText(t.receivedKobo)}`,
          `Moved to your wallets: ${nairaText(t.walletsKobo)}`,
          `Paid to bank accounts: ${nairaText(t.banksKobo)}`,
          ...(t.failed
            ? [`Failed transfers: ${t.failed}. The money came back to your salary account each time.`]
            : []),
        ];
        await s.email
          .queue(t.memberId, {
            key: `monthly:${t.memberId}:${lastMonth.toISOString().slice(0, 7)}`,
            subject: `Your PaySplit summary for ${name}`,
            body: lines.join("\n"),
            link: "/analytics",
            follows: "email",
          })
          .then(() => queued++)
          .catch((err: unknown) => log.warn({ memberId: t.memberId, err }, "monthly summary not queued"));
      }
    }
    return queued;
  }

  async function payTestSalaries() {
    if (!s.payments.startTestPayIn) return 0;
    const today = now();
    let sent = 0;
    for (const m of await s.money.paydayMembers()) {
      if (!isPayday(m.payday, today)) continue;
      if ((await s.money.salariesSince(m.id, lagosMonthStart(today))) > 0) continue;
      try {
        later("payday test salary", (await startTestSalary(m, m.expectedSalaryKobo))());
        sent++;
        await s.staffNotifications
          .add({
            kind: "payday_salary",
            memberId: m.id,
            title: "Payday test salary sent",
            body: `No salary had come this month, so a test salary of ${nairaText(m.expectedSalaryKobo)} was sent on their payday.`,
          })
          .catch((err: unknown) => log.warn({ memberId: m.id, err }, "staff notification not saved"));
      } catch (err) {
        log.error({ memberId: m.id, err }, "daily check: payday test salary not sent");
      }
    }
    if (sent) log.info({ sent }, "daily check: payday test salaries sent");
    return sent;
  }

  return {
    receive,
    reconcile,
    sendPayouts,

    /** Settles what is overdue without holding up the page that asked. Open pages reload if anything changed. */
    reconcileLater: (olderThanMs: number, memberId: string) =>
      later("reconcile", reconcile(olderThanMs, memberId)),

    /** Answers as soon as the payment has started. Open pages are told when it lands. */
    async testSalaryLater(member: { id: string; email: string }, amountKobo: bigint) {
      later("test salary", (await startTestSalary(member, amountKobo))());
    },

    /** Waits for the payment, for staff who want to see how it was split. */
    sendTestSalary: async (member: { id: string; email: string }, amountKobo: bigint) =>
      (await startTestSalary(member, amountKobo))(),

    async runNow(memberId: string) {
      if (!(await s.money.runNow(memberId)))
        throw new AppError("CONFLICT", { message: "There's nothing left for your rules to split." });
      // The ledger is settled. The bank transfers it queued go out after the answer.
      logActivity(s, {
        category: "activity",
        action: "run_now",
        memberId,
        detail: "Ran the rules on unallocated money",
      });
      later("run now", Promise.all([changed(memberId), sendPayouts(memberId)]));
    },

    /** Who a username or account ID belongs to, shown as the sender types, like a bank's account name check. */
    async recipient(memberId: string, to: string) {
      const found = await s.money.findRecipient(to);
      if (!found || found.id === memberId)
        throw new AppError("NOT_FOUND", {
          message:
            found?.id === memberId
              ? "That's your own account."
              : "No verified PaySplit member has that username or account ID.",
        });
      return {
        name: `${found.firstName} ${found.lastName}`.trim(),
        username: found.username,
        accountId: found.accountId,
      };
    },

    /** Instant: both salary accounts are inside PaySplit, so no bank is involved. Both members' pages reload. */
    async sendToMember(memberId: string, input: { to: string; amountKobo: bigint; key: string }) {
      if (input.amountKobo > maxTransferKobo)
        throw new AppError("VALIDATION_FAILED", {
          details: [{ field: "money", message: "You can send up to ₦1,000,000 at a time." }],
        });
      const found = await s.money.findRecipient(input.to);
      if (!found || found.id === memberId)
        throw new AppError("NOT_FOUND", {
          message: "No verified PaySplit member has that username or account ID.",
        });
      await s.money
        .sendToMember(memberId, { toId: found.id, amountKobo: input.amountKobo, key: input.key })
        .catch((err: unknown) => {
          if (err instanceof NotEnoughMoney)
            throw new AppError("VALIDATION_FAILED", {
              details: [{ field: "money", message: "You don't have that much in your salary account." }],
            });
          throw err;
        });
      logActivity(s, {
        category: "activity",
        action: "transfer_sent",
        memberId,
        detail: `${nairaText(input.amountKobo)} to ${`${found.firstName} ${found.lastName}`.trim()} (${found.accountId})`,
      });
      later("member transfer", Promise.all([changed(memberId), changed(found.id)]));
    },

    async moveToSalary(memberId: string, input: { walletId: string; amountKobo: bigint; key: string }) {
      const found = await s.money.moveToSalary(memberId, input).catch((err: unknown) => {
        if (err instanceof NotEnoughMoney)
          throw new AppError("VALIDATION_FAILED", { details: [{ field: "money", message: err.message }] });
        throw err;
      });
      if (!found) throw new AppError("NOT_FOUND");
      logActivity(s, {
        category: "activity",
        action: "wallet_move",
        memberId,
        detail: `${nairaText(input.amountKobo)} from a wallet to the salary account`,
      });
      later("wallet move", changed(memberId));
    },

    /**
     * A signed Flutterwave message. Only its id is used: the payment or transfer is looked up at Flutterwave, so a
     * made-up amount is never believed. Throwing makes Flutterwave send it again.
     */
    async handleEvent(event: { type: string; id: string; reference: string; payload: unknown }) {
      const key = { provider: s.payments.name, eventId: `${event.type}:${event.id}` };
      if ((await s.money.recordEvent({ ...key, type: event.type, payload: event.payload })) === "done")
        return;
      if (event.type === "charge.completed") {
        const payIn = await s.payments.findPayIn({ id: event.id });
        if (payIn) await receive(payIn);
      } else if (event.type === "transfer.completed")
        await check(s.payments.payoutReference(event.reference));
      await s.money.finishEvent(key);
    },

    /**
     * The daily check. Credits salaries whose webhook never arrived, finishes open payouts, and makes sure the
     * ledger still adds up. An account that doesn't is logged as an error for a person to look at, never "fixed".
     * In test mode it also plays the employer: a member whose payday is today and who has had no salary this month
     * gets a test salary of their expected amount, so payday works even when nobody presses the button.
     */
    async dailyCheck() {
      const payIns = await s.payments.listPayIns(new Date(now().getTime() - 3 * 86_400_000));
      let failed = 0;
      for (const payIn of payIns)
        await receive(payIn).catch((err: unknown) => {
          failed++;
          log.error({ providerReference: payIn.providerReference, err }, "daily check: pay-in not processed");
        });
      const payouts = await reconcile(10 * 60_000);
      const brokenAccounts = await s.money.brokenAccounts();
      if (brokenAccounts.length) log.error({ brokenAccounts }, "daily check: ledger does not add up");
      const paydaySalaries = await payTestSalaries();
      const purged = await s.admin.purgeOldLogs().catch(() => 0);
      const periodic = await remindersAndSummaries().catch(() => 0);
      // Emails a stopped instance left half sent are given up rather than risk sending twice; the rest are retried.
      const abandoned = await s.email.abandonStuck().catch(() => 0);
      const emails = await sendEmails(s, null, log);
      logActivity(s, {
        category: "system",
        level: failed || brokenAccounts.length ? "error" : "info",
        action: "daily_check",
        memberId: null,
        detail: `Checked ${payIns.length} salaries (${failed} failed) and ${payouts} transfers. ${brokenAccounts.length ? `${brokenAccounts.length} ledger accounts don't add up.` : "The ledger adds up."} ${paydaySalaries} payday test salaries sent. ${periodic} reminders and summaries queued, ${emails} waiting emails sent${abandoned ? `, ${abandoned} given up` : ""}. ${purged} log entries older than 90 days removed.`,
      });
      return {
        payIns: payIns.length,
        failed,
        payouts,
        brokenAccounts: brokenAccounts.length,
        paydaySalaries,
      };
    },

    async summary(memberId: string): Promise<MoneySummary> {
      const m = await s.money.summary(memberId);
      const salaryKobo = m.latest?.salaryKobo ?? 0n;
      const allocatedKobo = m.latest ? total(m.latest.parts) : 0n;
      // Run Now spends what is left of the newest salary first, then older money (owner decision D1).
      const leftKobo = salaryKobo > allocatedKobo ? salaryKobo - allocatedKobo : 0n;
      const runKobo = total(m.runNow);
      const fromSalaryKobo = runKobo < leftKobo ? runKobo : leftKobo;
      return {
        balance: ngn(m.balanceKobo),
        received: ngn(m.receivedKobo),
        distributed: ngn(m.distributedKobo),
        latest: m.latest && {
          salary: ngn(salaryKobo),
          allocated: ngn(allocatedKobo),
          // Run Now can pay a rule that a small salary skipped out of money from before, so this can't go below zero.
          remaining: ngn(leftKobo),
          receivedAt: m.latest.receivedAt.toISOString(),
          parts: m.latest.parts.map((p) => part(p, salaryKobo)),
        },
        cashFlow: m.cashFlow.map((c) => ({
          month: c.month,
          wallet: ngn(c.walletKobo),
          beneficiary: ngn(c.beneficiaryKobo),
        })),
        runNow: {
          total: ngn(runKobo),
          fromSalary: ngn(fromSalaryKobo),
          fromBalance: ngn(runKobo - fromSalaryKobo),
          parts: m.runNow.map((p) => part(p, salaryKobo)),
          tooSmall: m.tooSmall,
        },
      };
    },

    async transactions(
      memberId: string,
      q: {
        type?: TransactionRow["type"] | undefined;
        destinationId?: string | undefined;
        search?: string | undefined;
        from?: string | undefined;
        to?: string | undefined;
        cursor?: string | undefined;
      },
    ) {
      let cursor: [string, string, string] | null = null;
      if (q.cursor) {
        const [at = "", seq = "", id = ""] = Buffer.from(q.cursor, "base64url").toString().split("|");
        if (
          !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?[+-]\d\d(:\d\d)?$/.test(at) ||
          !/^\d$/.test(seq) ||
          !/^[0-9a-f-]{36}$/.test(id)
        )
          throw new AppError("VALIDATION_FAILED", {
            details: [{ field: "cursor", message: "Start again from the first page." }],
          });
        cursor = [at, seq, id];
      }
      const { rows, next } = await s.money.transactions(memberId, {
        limit: pageSize,
        cursor,
        ...(q.type ? { type: q.type } : {}),
        ...(q.destinationId ? { destinationId: q.destinationId } : {}),
        ...(q.search ? { search: q.search } : {}),
        ...(q.from ? { since: lagosDay(q.from) } : {}),
        ...(q.to ? { before: lagosDay(q.to, 1) } : {}),
      });
      return {
        data: rows.map(transactionView),
        nextCursor: next ? Buffer.from(next.join("|")).toString("base64url") : null,
      };
    },

    async transaction(memberId: string, id: string) {
      const { rows } = await s.money.transactions(memberId, { id, limit: 1, cursor: null });
      if (!rows[0]) throw new AppError("NOT_FOUND");
      return transactionView(rows[0]);
    },

    async receipt(member: ClerkMember, id: string) {
      const { rows } = await s.money.transactions(member.id, { id, limit: 1, cursor: null });
      if (!rows[0]) throw new AppError("NOT_FOUND");
      // Loaded when needed: no other request has to wait for the PDF library.
      const { receiptPdf } = await import("./pdf/documents.js");
      return receiptPdf(await owner(member), { ...rows[0], ...describe(rows[0]) });
    },

    async statement(member: ClerkMember, { from, to }: { from: string; to: string }) {
      const { openingKobo, rows } = await s.money.statement(member.id, {
        since: lagosDay(from),
        before: lagosDay(to, 1),
        limit: statementLimit + 1,
      });
      if (rows.length > statementLimit)
        throw new AppError("VALIDATION_FAILED", {
          details: [{ field: "from", message: "Too much happened in that time. Choose fewer days." }],
        });
      const { statementPdf } = await import("./pdf/documents.js");
      return statementPdf(await owner(member), {
        from: lagosDay(from),
        to: lagosDay(to),
        openingKobo,
        movements: rows.map((row) => ({ ...row, ...describe(row) })),
      });
    },

    notifications: async (memberId: string) => (await s.money.notifications(memberId)).map(notificationView),
    markRead: (memberId: string, id: string) => s.money.markRead(memberId, id),
    markReadUpTo: (memberId: string, id: string) => s.money.markReadUpTo(memberId, id),
    realtime: (memberId: string) => s.realtime.access(memberId),
  };
}
