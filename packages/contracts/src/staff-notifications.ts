import { z } from "zod";

/** What staff hear about in the admin bell. Separate from the activity log, which records what happened. */
export const staffNotificationKinds = [
  "kyc_review",
  "kyc_approved",
  "payday_salary",
  "payout_failed",
] as const;

export const StaffNotification = z.object({
  id: z.string().uuid(),
  kind: z.enum(staffNotificationKinds),
  title: z.string(),
  body: z.string(),
  /** The member it is about, for a link to their page. */
  memberId: z.string().nullable(),
  createdAt: z.string().datetime(),
  /** Read by the staff member asking. Each staff member has their own. */
  read: z.boolean(),
});
export type StaffNotification = z.infer<typeof StaffNotification>;

export const StaffNotifications = z.object({
  data: z.array(StaffNotification),
  unread: z.number().int().nonnegative(),
});
export type StaffNotifications = z.infer<typeof StaffNotifications>;
