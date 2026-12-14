import {
  type AdminMember,
  type AdminMemberDetail,
  type AdminSalary,
  type AdminSummary,
  type AdminTestSalaryResult,
  AppError,
  type AuditEntry,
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
      return {
        member: memberView(rows[0]),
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
