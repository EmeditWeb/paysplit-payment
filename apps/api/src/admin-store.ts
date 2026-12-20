import { type AuditRow, auditLog, type Db, sql } from "@paysplit/db";
import type { AdminMemberRow, AdminStore, PageAfter } from "./services.js";

type At = { id: string; at: string };
/** Asks for one row more than the page holds, which says whether there is another page. */
function page<Row extends At, T>(rows: Row[], limit: number, view: (row: Row) => T) {
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return { rows: shown.map(view), next: rows.length > limit && last ? { at: last.at, id: last.id } : null };
}
const before = (after: PageAfter | null, at: ReturnType<typeof sql>, id: ReturnType<typeof sql>) =>
  after ? sql`(${at}, ${id}::text) < (${after.at}::timestamptz, ${after.id})` : sql`true`;
const fullName = sql`trim(m.first_name || ' ' || m.last_name)`;

export function createAdminStore(db: Db): AdminStore {
  return {
    async summary() {
      const { rows } = await db.execute<{
        total: number;
        verified: number;
        review: number;
        kobo: string;
      }>(sql`
        select count(*)::int as total,
          count(*) filter (where kyc_status = 'approved')::int as verified,
          count(*) filter (where kyc_status = 'pending_review')::int as review,
          (select coalesce(sum(amount_kobo), 0)::text from salary_payments) as kobo
        from members`);
      const r = rows[0];
      return {
        total: r?.total ?? 0,
        verified: r?.verified ?? 0,
        inReview: r?.review ?? 0,
        receivedKobo: BigInt(r?.kobo ?? 0),
      };
    },

    async members({ limit, after, id, search, status }) {
      const { rows } = await db.execute<
        At & {
          account_id: string;
          username: string | null;
          first_name: string;
          last_name: string;
          email: string;
          country: string | null;
          kyc_status: AdminMemberRow["kycStatus"];
          payday: number | null;
          expected: string | null;
          received: string;
          avatar: string | null;
          bank_name: string | null;
          last_four: string | null;
          created_at: string | Date;
        }
      >(sql`
        select m.id, m.account_id, m.username, m.first_name, m.last_name, m.email, m.country, m.kyc_status, m.payday,
          m.expected_salary_kobo::text as expected, m.created_at, m.created_at::text as at,
          (select coalesce(sum(p.amount_kobo), 0)::text from salary_payments p where p.member_id = m.id) as received,
          (select f.url from files f where f.owner_id = m.id and f.purpose = 'avatar') as avatar,
          a.bank_name, right(a.account_number, 4) as last_four
        from members m left join salary_accounts a on a.member_id = m.id
        where ${before(after, sql`m.created_at`, sql`m.id`)}
          and ${id ? sql`m.id = ${id}` : sql`true`}
          and ${
            search
              ? sql`strpos(lower(concat_ws(' ', m.first_name, m.last_name, m.email, m.username, m.account_id)), lower(${search})) > 0`
              : sql`true`
          }
          and ${
            status === "verified"
              ? sql`m.kyc_status = 'approved'`
              : status === "review"
                ? sql`m.kyc_status = 'pending_review'`
                : status === "unverified"
                  ? sql`m.kyc_status <> 'approved'`
                  : sql`true`
          }
        order by m.created_at desc, m.id::text desc limit ${limit + 1}`);
      return page(rows, limit, (r) => ({
        id: r.id,
        accountId: r.account_id,
        username: r.username,
        firstName: r.first_name,
        lastName: r.last_name,
        email: r.email,
        country: r.country,
        kycStatus: r.kyc_status,
        payday: r.payday,
        expectedSalaryKobo: r.expected === null ? null : BigInt(r.expected),
        receivedKobo: BigInt(r.received),
        avatarUrl: r.avatar,
        bankName: r.bank_name,
        lastFour: r.last_four,
        createdAt: new Date(r.created_at),
      }));
    },

    async salaries({ limit, after }) {
      const { rows } = await db.execute<
        At & {
          member_id: string;
          name: string;
          kobo: string;
          received_at: string | Date;
          status: "pending" | "successful" | "partially_completed" | "failed" | null;
          allocated: string | null;
        }
      >(sql`
        select p.id, p.member_id, ${fullName} as name, p.amount_kobo::text as kobo, p.received_at,
          p.created_at::text as at, r.status, r.allocated_kobo::text as allocated
        from salary_payments p join members m on m.id = p.member_id
          left join split_runs r on r.salary_payment_id = p.id and r.kind = 'auto'
        where ${before(after, sql`p.created_at`, sql`p.id`)}
        order by p.created_at desc, p.id::text desc limit ${limit + 1}`);
      return page(rows, limit, (r) => ({
        id: r.id,
        memberId: r.member_id,
        memberName: r.name,
        amountKobo: BigInt(r.kobo),
        receivedAt: new Date(r.received_at),
        split: r.status && { status: r.status, allocatedKobo: BigInt(r.allocated ?? 0) },
      }));
    },

    async auditLog({ limit, after }, filter) {
      const { rows } = await db.execute<
        At & {
          actor_id: string;
          actor_name: string;
          category: AuditRow["category"];
          level: AuditRow["level"];
          action: AuditRow["action"];
          member_id: string | null;
          name: string | null;
          detail: string | null;
          device: string | null;
          city: string | null;
          created_at: string | Date;
        }
      >(sql`
        select l.id, l.actor_id, l.actor_name, l.category, l.level, l.action, l.member_id,
          case when m.id is null then null else ${fullName} end as name, l.detail, l.device, l.city, l.created_at,
          l.created_at::text as at
        from audit_log l left join members m on m.id = l.member_id
        where ${before(after, sql`l.created_at`, sql`l.id`)}
          ${filter.category ? sql`and l.category = ${filter.category}` : sql``}
          ${filter.memberId ? sql`and l.member_id = ${filter.memberId}` : sql``}
        order by l.created_at desc, l.id::text desc limit ${limit + 1}`);
      return page(rows, limit, (r) => ({
        id: r.id,
        actorId: r.actor_id,
        actorName: r.actor_name,
        category: r.category,
        level: r.level,
        action: r.action,
        memberId: r.member_id,
        memberName: r.name,
        detail: r.detail,
        device: r.device,
        city: r.city,
        createdAt: new Date(r.created_at),
      }));
    },

    async signedInFromBefore(memberId, place, eventId) {
      const { rows } = await db.execute(sql`
        select 1 from audit_log
        where member_id = ${memberId} and action = 'sign_in' and event_id is distinct from ${eventId ?? null}
          and device is not distinct from ${place.device} and city is not distinct from ${place.city}
        limit 1`);
      return rows.length > 0;
    },

    async logCounts(memberId) {
      const { rows } = await db.execute<{ category: AuditRow["category"]; n: number }>(sql`
        select category, count(*)::int as n from audit_log
        where created_at > now() - interval '90 days' ${memberId ? sql`and member_id = ${memberId}` : sql``}
        group by category`);
      const counts = { auth: 0, activity: 0, staff: 0, navigation: 0, system: 0 };
      for (const r of rows) counts[r.category] = r.n;
      return counts;
    },

    async purgeOldLogs() {
      // The database itself refuses anything else: a newer row, or any staff action.
      const done = await db.execute(sql`
        delete from audit_log where category <> 'staff' and created_at < now() - interval '90 days'`);
      return done.rowCount ?? 0;
    },

    async recordAudit(entry) {
      // A repeated provider event (same eventId) is already logged, so it is skipped.
      await db.insert(auditLog).values(entry).onConflictDoNothing();
    },

    async announce({ title, body, link }, entry) {
      return db.transaction(async (tx) => {
        // The entry's unique event id goes in first, so a repeat stops here and sends nothing.
        const [logged] = await tx
          .insert(auditLog)
          .values(entry)
          .onConflictDoNothing()
          .returning({ id: auditLog.id });
        if (!logged) return null;
        const sent = await tx.execute(sql`
          insert into notifications (member_id, kind, title, body, link)
          select id, 'account', ${title}, ${body}, ${link} from members where closed_at is null`);
        return sent.rowCount ?? 0;
      });
    },
  };
}
