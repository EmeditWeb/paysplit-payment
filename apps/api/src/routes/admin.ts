import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  AdminMember,
  AdminMemberDetail,
  AdminMemberQuery,
  AdminSalary,
  AdminSummary,
  AdminTestSalaryResult,
  AnnouncementInput,
  AnnouncementResult,
  AppError,
  AuditLog,
  AuditLogQuery,
  can,
  ErrorBody,
  KycDecision,
  ListQuery,
  listOf,
  type Permission,
  RealtimeAccess,
  ReminderInput,
  ReminderResult,
  roleFrom,
  StaffNotifications,
  TestSalaryInput,
} from "@paysplit/contracts";
import { createAdmin } from "../admin.js";
import { validationHook } from "../errors.js";
import { createKyc } from "../kyc.js";
import type { Logger } from "../logger.js";
import type { ClerkMember, Services } from "../services.js";
import { type MemberEnv, requirePermission } from "./session.js";

const security = [{ bearer: [] }];
const tags = ["Staff"];
const ok = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: { "application/json": { schema } },
});
const problem = (description: string) => ok(description, ErrorBody);
const json = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { "application/json": { schema } } },
});
const guarded = { 401: problem("Not signed in"), 403: problem("Your role can't do this") };
const params = z.object({ id: z.string().min(1).max(64) });

const routes = {
  summary: createRoute({
    method: "get",
    path: "/admin/summary",
    tags,
    summary: "Totals across all members",
    security,
    responses: { 200: ok("The totals", AdminSummary), ...guarded },
  }),
  members: createRoute({
    method: "get",
    path: "/admin/members",
    tags,
    summary: "Search members, newest first",
    description:
      "`search` matches name, email, username or account ID. `status=review` is the KYC review queue.",
    security,
    request: { query: AdminMemberQuery },
    responses: { 200: ok("Members", listOf(AdminMember)), 400: problem("Invalid query"), ...guarded },
  }),
  member: createRoute({
    method: "get",
    path: "/admin/members/{id}",
    tags,
    summary: "One member: verification, wallets, beneficiaries, rules and newest transactions",
    security,
    request: { params },
    responses: { 200: ok("The member", AdminMemberDetail), 404: problem("No such member"), ...guarded },
  }),
  review: createRoute({
    method: "post",
    path: "/admin/members/{id}/kyc-decision",
    tags,
    summary: "Decide a verification that needs a person (admins only)",
    description:
      "Approve it, reject it, or ask for another try. Written to the audit log. No one can decide their own.",
    security,
    request: { params, ...json(KycDecision) },
    responses: {
      204: { description: "Decided" },
      400: problem("A reason is missing"),
      404: problem("No such member"),
      409: problem("Not waiting for a review"),
      ...guarded,
    },
  }),
  remind: createRoute({
    method: "post",
    path: "/admin/members/{id}/reminders",
    tags,
    summary: "Remind a member to finish setting up their account (admins only)",
    description:
      "Each step goes to the member's bell and opens the page where it is done. Steps they have finished, or were reminded of and haven't opened, are left out. Written to the audit log.",
    security,
    request: { params, ...json(ReminderInput) },
    responses: {
      200: ok("Sent", ReminderResult),
      400: problem("No step chosen"),
      404: problem("No such member"),
      409: problem("Nothing left to remind them of"),
      ...guarded,
    },
  }),
  announce: createRoute({
    method: "post",
    path: "/admin/announcements",
    tags,
    summary: "Send one message to every member's bell (admins only)",
    description:
      "Goes to every open account and opens the chosen page. In the app only: no email or phone push. The same `key` is never sent twice. Written to the audit log.",
    security,
    request: json(AnnouncementInput),
    responses: {
      200: ok("Sent", AnnouncementResult),
      400: problem("Invalid message"),
      409: problem("Already sent"),
      ...guarded,
    },
  }),
  testSalary: createRoute({
    method: "post",
    path: "/admin/members/{id}/test-salaries",
    tags,
    summary: "Send a verified member a test salary (admins only, test keys only)",
    description: "Waits for it to arrive and returns how it was split. Written to the audit log.",
    security,
    request: { params, ...json(TestSalaryInput) },
    responses: {
      200: ok("Sent", AdminTestSalaryResult),
      400: problem("Invalid amount"),
      404: problem("No such member, or live keys"),
      409: problem("Not verified yet"),
      429: problem("Daily limit reached"),
      ...guarded,
    },
  }),
  salaries: createRoute({
    method: "get",
    path: "/admin/salaries",
    tags,
    summary: "Every confirmed salary and what its split did, newest first",
    security,
    request: { query: ListQuery },
    responses: { 200: ok("Salaries", listOf(AdminSalary)), 400: problem("Invalid query"), ...guarded },
  }),
  auditLog: createRoute({
    method: "get",
    path: "/admin/audit-log",
    tags,
    summary: "The activity log, newest first",
    description:
      "Sections: auth (sign-ups, sign-ins with device and approximate city, sign-outs, security changes), activity (salaries, Run Now, transfers, wallet moves, setup changes), staff (what staff did), navigation (page visits) and system (server errors, providers not answering, the daily check, refused webhooks). Written only by the server. Kept 90 days; staff actions are kept for good.",
    security,
    request: { query: AuditLogQuery },
    responses: { 200: ok("Entries", AuditLog), 400: problem("Invalid query"), ...guarded },
  }),
  notifications: createRoute({
    method: "get",
    path: "/admin/notifications",
    tags,
    summary: "The admin bell: newest 30, with this staff member's unread count",
    description:
      "Verifications waiting for review, members newly verified, payday test salaries and failed transfers. Separate from the activity log. Each staff member has their own read marks.",
    security,
    responses: { 200: ok("Notifications", StaffNotifications), ...guarded },
  }),
  readNotification: createRoute({
    method: "post",
    path: "/admin/notifications/{id}/read",
    tags,
    summary: "Mark one bell notification read",
    security,
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: { 204: { description: "Read" }, 400: problem("Not a notification ID"), ...guarded },
  }),
  readAllNotifications: createRoute({
    method: "post",
    path: "/admin/notifications/read-all",
    tags,
    summary: "Mark every bell notification read",
    security,
    responses: { 204: { description: "Read" }, ...guarded },
  }),
  realtime: createRoute({
    method: "get",
    path: "/admin/realtime",
    tags,
    summary: "Where staff pages listen for changes",
    description:
      "An address for EventSource, valid for an hour. Says only that something changed, never what.",
    security,
    responses: { 200: ok("The address", RealtimeAccess), ...guarded },
  }),
};

export function adminRoutes(
  services: Services | undefined,
  logger: Logger,
  opts: { onAccountError?: (err: unknown) => void } = {},
) {
  const app = new OpenAPIHono<MemberEnv>({ defaultHook: validationHook });
  // Every route needs a member of staff; some need more.
  app.use("/admin/*", requirePermission(services, "users:read"));
  const allow = (staff: ClerkMember, permission: Permission) => {
    if (!can(roleFrom(staff.publicMetadata), permission)) throw new AppError("FORBIDDEN");
    return staff;
  };
  const admin = () => createAdmin(services as Services, logger);

  return app
    .openapi(routes.summary, async (c) => c.json(await admin().summary(), 200))
    .openapi(routes.members, async (c) => c.json(await admin().members(c.req.valid("query")), 200))
    .openapi(routes.member, async (c) => c.json(await admin().member(c.req.valid("param").id), 200))
    .openapi(routes.review, async (c) => {
      const staff = allow(c.get("member"), "kyc:review");
      await createKyc(services as Services, opts).review(staff, c.req.valid("param").id, c.req.valid("json"));
      return c.body(null, 204);
    })
    .openapi(routes.remind, async (c) => {
      const staff = allow(c.get("member"), "reminders:send");
      return c.json(await admin().remind(staff, c.req.valid("param").id, c.req.valid("json").steps), 200);
    })
    .openapi(routes.announce, async (c) => {
      const staff = allow(c.get("member"), "announcements:send");
      return c.json(await admin().announce(staff, c.req.valid("json")), 200);
    })
    .openapi(routes.testSalary, async (c) => {
      const staff = allow(c.get("member"), "pay-ins:create");
      const kobo = BigInt(c.req.valid("json").money.amountMinor);
      return c.json(await admin().sendTestSalary(staff, c.req.valid("param").id, kobo), 200);
    })
    .openapi(routes.salaries, async (c) => {
      allow(c.get("member"), "split-runs:read");
      return c.json(await admin().salaries(c.req.valid("query")), 200);
    })
    .openapi(routes.realtime, async (c) =>
      c.json(await (services as Services).realtime.access(c.get("userId"), "staff"), 200),
    )
    .openapi(routes.notifications, async (c) =>
      c.json(await (services as Services).staffNotifications.list(c.get("userId")), 200),
    )
    .openapi(routes.readAllNotifications, async (c) => {
      await (services as Services).staffNotifications.readAll(c.get("userId"));
      return c.body(null, 204);
    })
    .openapi(routes.readNotification, async (c) => {
      await (services as Services).staffNotifications.read(c.get("userId"), c.req.valid("param").id);
      return c.body(null, 204);
    })
    .openapi(routes.auditLog, async (c) => {
      allow(c.get("member"), "audit-log:read");
      return c.json(await admin().auditLog(c.req.valid("query")), 200);
    });
}
