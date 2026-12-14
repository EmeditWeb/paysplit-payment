import { type Db, eq, sql, staffNotificationReads, staffNotifications } from "@paysplit/db";
import type { StaffNotificationStore } from "./services.js";

/** Older ones don't count as unread, so a new staff member doesn't start with a red dot full of history. */
const recent = sql`now() - interval '30 days'`;

export function createStaffNotificationStore(db: Db): StaffNotificationStore {
  return {
    async add(n) {
      await db.insert(staffNotifications).values(n);
    },

    async list(staffId) {
      const { rows } = await db.execute<{
        id: string;
        kind: "kyc_review" | "kyc_approved" | "payday_salary" | "payout_failed";
        member_id: string | null;
        title: string;
        body: string;
        created_at: Date | string;
        read: boolean;
      }>(sql`
        select n.id, n.kind, n.member_id, n.title, n.body, n.created_at,
          (r.notification_id is not null) as read
        from ${staffNotifications} n
        left join ${staffNotificationReads} r on r.notification_id = n.id and r.staff_id = ${staffId}
        order by n.created_at desc, n.id
        limit 30`);
      const [count] = (
        await db.execute<{ n: number }>(sql`
          select count(*)::int as n from ${staffNotifications} n
          where n.created_at > ${recent} and not exists (
            select 1 from ${staffNotificationReads} r where r.notification_id = n.id and r.staff_id = ${staffId})`)
      ).rows;
      return {
        data: rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          memberId: r.member_id,
          title: r.title,
          body: r.body,
          createdAt: new Date(r.created_at).toISOString(),
          read: r.read,
        })),
        unread: count?.n ?? 0,
      };
    },

    async read(staffId, id) {
      const [found] = await db
        .select({ id: staffNotifications.id })
        .from(staffNotifications)
        .where(eq(staffNotifications.id, id));
      if (!found) return;
      await db.insert(staffNotificationReads).values({ staffId, notificationId: id }).onConflictDoNothing();
    },

    async readAll(staffId) {
      await db.execute(sql`
        insert into ${staffNotificationReads} (staff_id, notification_id)
        select ${staffId}, id from ${staffNotifications} where created_at > ${recent}
        on conflict do nothing`);
    },
  };
}
