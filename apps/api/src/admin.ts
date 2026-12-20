import {
  type AdminMember,
  type AdminMemberDetail,
  type AdminSalary,
  type AdminSummary,
  type AdminTestSalaryResult,
  type AnnouncementInput,
  type AnnouncementResult,
  AppError,
  type AuditEntry,
  announcementPages,
  type ReminderResult,
  type SetupStep,
  setupSteps,
} from "@paysplit/contracts";
import { maskPhone } from "@paysplit/domain";
import { actor } from "./kyc.js";
import type { Logger } from "./logger.js";
import { createMoney } from "./money.js";
import type { AdminMemberRow, ClerkMember, PageAfter, Services } from "./services.js";
import { createSplit } from "./split.js";

const ngn = (kobo: bigint) => ({ amountMinor: Number(kobo), currency: "NGN" as const });
const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });

const memberView = (m: AdminMemberRow): AdminMember => ({
  id: m.id,
  accountId: m.accountId,
  username: m.username,
  name: `${m.firstName} ${m.lastName}`.trim() || "Unnamed member",
  email: m.email,
  country: m.country,
  avatarUrl: m.avatarUrl,
  kycStatus: m.kycStatus,
  payday: m.payday,
  expectedSalary: m.expectedSalaryKobo === null ? null : ngn(m.expectedSalaryKobo),
  salaryReceived: ngn(m.receivedKobo),
  salaryAccount: m.bankName && m.lastFour ? { bankName: m.bankName, lastFour: m.lastFour } : null,
  createdAt: m.createdAt.toISOString(),
});

/** The opaque cursor for a list: the last row's time and id. */
const encode = (next: PageAfter | null) => next && Buffer.from(`${next.at}|${next.id}`).toString("base64url");
function decode(cursor: string | undefined): PageAfter | null {
  if (!cursor) return null;
  const [at = "", id = ""] = Buffer.from(cursor, "base64url").toString().split("|");
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?[+-]\d\d(:\d\d)?$/.test(at) || !/^[\w-]{1,64}$/.test(id))
    throw new AppError("VALIDATION_FAILED", {
      details: [{ field: "cursor", message: "Start again from the first page." }],
    });
  return { at, id };
}
/** Waiting for a reviewer, or refused: nothing the member can do, so nothing to remind them of. */
const kycIsTheirs = (status: AdminMemberRow["kycStatus"]) =>
  !["approved", "pending_review", "rejected"].includes(status);

type PageQuery = { limit: number; cursor?: string | undefined };

/** What staff can see and do. The routes check which member of staff may do what. */
export function createAdmin(s: Services, log: Logger) {
  const money = createMoney(s, log);
  const split = createSplit(s);

  return {
    async summary(): Promise<AdminSummary> {
      const { receivedKobo, ...counts } = await s.admin.summary();
      return { ...counts, salaryReceived: ngn(receivedKobo) };
    },

    async members(q: PageQuery & { search?: string | undefined; status: AdminStatus }) {
      const { rows, next } = await s.admin.members({
        limit: q.limit,
        after: decode(q.cursor),
        status: q.status,
        ...(q.search ? { search: q.search } : {}),
      });
      return { data: rows.map(memberView), nextCursor: encode(next) };
    },

    async member(id: string): Promise<AdminMemberDetail> {
      const { rows } = await s.admin.members({ id, limit: 1, after: null, status: "all" });
      if (!rows[0]) throw new AppError("NOT_FOUND");
      const [{ member, check }, wallets, beneficiaries, rules, transactions] = await Promise.all([
        s.kyc.state(id),
        split.wallets(id),
        s.split.beneficiaries(id),
        split.rules(id),
        money.transactions(id, {}),
      ]);
      const row = rows[0];
      const todo: Record<SetupStep, boolean> = {
        photo: !row.avatarUrl,
        username: !row.username,
        kyc: kycIsTheirs(row.kycStatus),
        salary: row.expectedSalaryKobo === null || row.payday === null,
        wallet: !wallets.length,
        beneficiary: !beneficiaries.length,
        rule: !rules.length,
      };
      return {
        member: memberView(row),
        // A closed account has nobody left to finish it.
        unfinished: member?.closedAt ? [] : (Object.keys(todo) as SetupStep[]).filter((step) => todo[step]),
        kyc: check && {
          method: check.method,
          maskedIdNumber: check.idNumberMasked,
          nameMatched: check.nameMatched,
          faceAttempts: check.selfieAttempts,
          faceMatch: check.selfieConfidence,
          reason: check.reason,
          decidedAt: check.decidedAt?.toISOString() ?? null,
        },
        maskedPhone: member?.phoneNumber ? maskPhone(member.phoneNumber) : null,
        wallets,
        beneficiaries: beneficiaries.map((b) => ({
          id: b.id,
          name: b.name,
          bankName: b.bankName,
          lastFour: b.accountNumber.slice(-4),
          category: b.category,
        })),
        rules,
        transactions: transactions.data,
      };
    },

    /**
     * Puts a reminder in the member's bell for each step, each opening the page where it is done. Finished steps are
     * refused, and a reminder they haven't opened yet isn't sent twice.
     */
    async remind(staff: ClerkMember, memberId: string, steps: SetupStep[]): Promise<ReminderResult> {
      const { unfinished } = await this.member(memberId);
      const wanted = unfinished.filter((step) => steps.includes(step));
      if (!wanted.length)
        throw new AppError("CONFLICT", { message: "They've already done this. Refresh the page." });
      const waiting = new Set(
        (await s.money.notifications(memberId)).filter((n) => !n.readAt).map((n) => n.link),
      );
      const sent = wanted.filter((step) => !waiting.has(setupSteps[step].link));
      if (!sent.length)
        throw new AppError("CONFLICT", {
          message: "They already have these reminders and haven't opened them yet.",
        });
      await s.admin.recordAudit({
        ...actor(staff),
        action: "reminder_sent",
        memberId,
        detail: sent.map((step) => setupSteps[step].label).join(", "),
      });
      // Newest shows first in the bell, so the first step is written last.
      for (const step of [...sent].reverse()) {
        const { title, body, link } = setupSteps[step];
        await s.money.notify(memberId, { kind: "account", title, body, link });
      }
      // Already saved: if this fails, they see it the next time a page loads.
      await s.realtime
        .publish(memberId)
        .catch((err: unknown) => log.warn({ memberId, err }, "realtime: publish failed"));
      return { sent };
    },

    /** Puts one message in every open account's bell. */
    async announce(
      staff: ClerkMember,
      { title, body, page, key }: AnnouncementInput,
    ): Promise<AnnouncementResult> {
      const { label, link } = announcementPages[page];
      const sentTo = await s.admin.announce(
        { title, body, link },
        {
          ...actor(staff),
          action: "announcement_sent",
          memberId: null,
          detail: `${title}: ${body} (opens ${label})`,
          eventId: `announcement:${key}`,
        },
      );
      if (sentTo === null) throw new AppError("CONFLICT", { message: "This message was already sent." });
      // Already saved: if this fails, members see it the next time a page loads.
      await Promise.all([s.realtime.publishEveryone(), s.realtime.publishStaff()]).catch((err: unknown) =>
        log.warn({ err }, "realtime: publish failed"),
      );
      return { sentTo };
    },

    async salaries(q: PageQuery) {
      const { rows, next } = await s.admin.salaries({ limit: q.limit, after: decode(q.cursor) });
      const data = rows.map(
        (r): AdminSalary => ({
          id: r.id,
          reference: `PS-${r.id.slice(0, 8).toUpperCase()}`,
          member: { id: r.memberId, name: r.memberName },
          money: ngn(r.amountKobo),
          split: r.split && { status: r.split.status, allocated: ngn(r.split.allocatedKobo) },
          receivedAt: r.receivedAt.toISOString(),
        }),
      );
      return { data, nextCursor: encode(next) };
    },

    async auditLog(
      q: PageQuery & { category?: AuditEntry["category"] | undefined; member?: string | undefined },
    ) {
      const filter = { category: q.category ?? null, memberId: q.member ?? null };
      const [{ rows, next }, counts] = await Promise.all([
        s.admin.auditLog({ limit: q.limit, after: decode(q.cursor) }, filter),
        s.admin.logCounts(filter.memberId),
      ]);
      const data = rows.map(
        (r): AuditEntry => ({
          id: r.id,
          // A member acting for themself is shown by name; staff by the name they had then.
          actor: r.actorId === r.memberId && r.memberName ? r.memberName : r.actorName,
          category: r.category,
          level: r.level,
          action: r.action,
          member: r.memberId ? { id: r.memberId, name: r.memberName ?? "Deleted member" } : null,
          detail: r.detail,
          device: r.device,
          city: r.city,
          createdAt: r.createdAt.toISOString(),
        }),
      );
      return { data, nextCursor: encode(next), counts };
    },

    /** Pays a verified member a test salary and returns how their rules split it. */
    async sendTestSalary(
      staff: ClerkMember,
      memberId: string,
      amountKobo: bigint,
    ): Promise<AdminTestSalaryResult> {
      const { member, account } = await s.kyc.state(memberId);
      if (!member) throw new AppError("NOT_FOUND");
      if (member.kycStatus !== "approved" || !account)
        throw new AppError("CONFLICT", {
          message: "This member needs a verified identity and a salary account first.",
        });
      // Only exists with test keys. Checked before the log says one was sent.
      if (!s.payments.startTestPayIn) throw new AppError("NOT_FOUND");
      // Written first: if sending fails half way, the attempt is still on record.
      await s.admin.recordAudit({
        ...actor(staff),
        action: "test_salary_started",
        memberId,
        detail: naira.format(Number(amountKobo) / 100),
      });
      const { status } = await money.sendTestSalary({ id: memberId, email: member.email }, amountKobo);
      return { status, split: status === "arrived" ? (await money.summary(memberId)).latest : null };
    },
  };
}
type AdminStatus = "all" | "verified" | "unverified" | "review";
