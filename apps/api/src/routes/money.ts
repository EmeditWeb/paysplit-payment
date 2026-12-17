import { timingSafeEqual } from "node:crypto";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  AppError,
  ErrorBody,
  listOf,
  MoneySummary,
  NotificationView,
  paymentPinHeader,
  ReadNotificationsInput,
  RealtimeAccess,
  StatementQuery,
  TestSalaryInput,
  TransactionQuery,
  TransactionView,
  TransferInput,
  TransferRecipient,
  TransferRecipientQuery,
  WalletMoveInput,
} from "@paysplit/contracts";
import { logActivity } from "../activity.js";
import type { Env } from "../env.js";
import { validationHook } from "../errors.js";
import type { Logger } from "../logger.js";
import { createMoney } from "../money.js";
import { createPaymentPin } from "../payment-pin.js";
import type { Services } from "../services.js";
import { loadMember, requireAccount, requireVerified, type SessionEnv } from "./session.js";

const security = [{ bearer: [] }];
const ok = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: { "application/json": { schema } },
});
const pdf = (description: string) => ({
  description,
  content: { "application/pdf": { schema: z.string().openapi({ format: "binary" }) } },
});
/** Holds a member's finances, so nothing on the way may keep a copy. */
const pdfHeaders = (name: string) => ({
  "Content-Type": "application/pdf",
  "Content-Disposition": `attachment; filename="${name}.pdf"`,
  "Cache-Control": "private, no-store",
});
const problem = (description: string) => ok(description, ErrorBody);
const json = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { "application/json": { schema } } },
});
const guarded = { 401: problem("Not signed in"), 403: problem("Identity not verified") };
const byId = { params: z.object({ id: z.uuid() }) };
const tags = ["Money"];
const overdueMs = 60_000;

const routes = {
  summary: createRoute({
    method: "get",
    path: "/money/summary",
    tags,
    summary: "Salary balance, the newest split and cash flow",
    security,
    responses: { 200: ok("The member's money at a glance", MoneySummary), ...guarded },
  }),
  transactions: createRoute({
    method: "get",
    path: "/transactions",
    tags,
    summary: "Money in and out, newest first",
    security,
    request: { query: TransactionQuery },
    responses: { 200: ok("One page", listOf(TransactionView)), 400: problem("Invalid filter"), ...guarded },
  }),
  transaction: createRoute({
    method: "get",
    path: "/transactions/{id}",
    tags,
    summary: "One transaction",
    security,
    request: byId,
    responses: {
      200: ok("The transaction", TransactionView),
      404: problem("No such transaction"),
      ...guarded,
    },
  }),
  receipt: createRoute({
    method: "get",
    path: "/transactions/{id}/receipt",
    tags,
    summary: "One transaction as a PDF",
    security,
    request: byId,
    responses: { 200: pdf("The receipt"), 404: problem("No such transaction"), ...guarded },
  }),
  statement: createRoute({
    method: "get",
    path: "/statements",
    tags,
    summary: "A salary account statement as a PDF",
    description:
      "Covers whole days in Nigerian time, at most a year. Opening and closing balances include payouts still on their way.",
    security,
    request: { query: StatementQuery },
    responses: { 200: pdf("The statement"), 400: problem("Invalid period"), ...guarded },
  }),
  runNow: createRoute({
    method: "post",
    path: "/split-runs",
    tags,
    summary: "Run Now: split what is left of the newest salary",
    description:
      "Runs active rules that have not already paid out of the newest salary, so repeating it never pays a rule twice. The summary's runNow shows what it will do, and how much of it comes from what is left of the newest salary (fromSalary) and from older money in the salary account (fromBalance).",
    security,
    responses: {
      200: ok("The money after the run", MoneySummary),
      409: problem("Nothing to split"),
      ...guarded,
    },
  }),
  recipient: createRoute({
    method: "get",
    path: "/transfer-recipients",
    tags,
    summary: "Check who a username or account ID belongs to before sending money",
    description:
      "Only verified members can be found. Shows their full name, like a bank's account name check. Limited to 60 lookups an hour.",
    security,
    request: { query: TransferRecipientQuery },
    responses: {
      200: ok("The member", TransferRecipient),
      404: problem("No verified member with that username or account ID, or it is your own"),
      ...guarded,
    },
  }),
  transfer: createRoute({
    method: "post",
    path: "/transfers",
    tags,
    summary: "Send money to another PaySplit member",
    description:
      "Moves money from your salary account to theirs at once, in one ledger entry. Up to ₦1,000,000 at a time and 20 transfers an hour. Sending the same key again never sends twice.",
    security,
    request: json(TransferInput),
    responses: {
      200: ok("The money after the transfer", MoneySummary),
      400: problem("Not enough in the salary account, or over the limit"),
      404: problem("No verified member with that username or account ID"),
      ...guarded,
    },
  }),
  move: createRoute({
    method: "post",
    path: "/wallet-moves",
    tags,
    summary: "Move money from a wallet back to the salary account",
    security,
    request: json(WalletMoveInput),
    responses: {
      200: ok("The money after the move", MoneySummary),
      400: problem("Not enough in the wallet"),
      404: problem("No such wallet"),
      ...guarded,
    },
  }),
  testSalary: createRoute({
    method: "post",
    path: "/test-salaries",
    tags,
    summary: "Send yourself a test salary (test mode only)",
    description:
      "Starts a test bank transfer at Flutterwave and answers at once. When it is confirmed it is split, and open pages hear about it through `/v1/realtime`. No real money moves. 404 with live keys.",
    security,
    request: json(TestSalaryInput),
    responses: {
      202: { description: "Started" },
      400: problem("Invalid amount"),
      404: problem("Not in test mode"),
      429: problem("Daily limit reached"),
      ...guarded,
    },
  }),
  notifications: createRoute({
    method: "get",
    path: "/notifications",
    tags: ["Notifications"],
    summary: "The newest 50 notifications",
    security,
    responses: { 200: ok("Newest first", listOf(NotificationView)), ...guarded },
  }),
  read: createRoute({
    method: "post",
    path: "/notifications/{id}/read",
    tags: ["Notifications"],
    summary: "Mark a notification as read",
    security,
    request: byId,
    responses: { 204: { description: "Marked" }, ...guarded },
  }),
  readUpTo: createRoute({
    method: "post",
    path: "/notifications/read",
    tags: ["Notifications"],
    summary: "Mark all notifications as read",
    description: "Marks the given notification and every older one. Newer ones stay unread.",
    security,
    request: json(ReadNotificationsInput),
    responses: { 204: { description: "Marked" }, 400: problem("Invalid id"), ...guarded },
  }),
  realtime: createRoute({
    method: "get",
    path: "/realtime",
    tags,
    summary: "Where to listen for changes",
    description: "An address for EventSource, valid for an hour. null when realtime is not set up.",
    security,
    responses: { 200: ok("The address", RealtimeAccess), ...guarded },
  }),
};

export function moneyRoutes(services: Services | undefined, logger: Logger) {
  const app = new OpenAPIHono<SessionEnv>({ defaultHook: validationHook });
  // Looking at your own money, which is empty until you are verified, is open to every member. Moving it is not.
  const account = requireAccount(services);
  for (const path of ["/money", "/transactions", "/notifications", "/realtime"]) {
    app.use(path, account);
    app.use(`${path}/*`, account);
  }
  const verified = requireVerified(services);
  for (const path of [
    "/statements",
    "/split-runs",
    "/wallet-moves",
    "/test-salaries",
    "/transfers",
    "/transfer-recipients",
  ]) {
    app.use(path, verified);
    app.use(`${path}/*`, verified);
  }
  // Money leaving the account needs the payment PIN. Checked after the member is known to be verified.
  for (const path of ["/split-runs", "/wallet-moves", "/transfers"])
    app.use(path, async (c, next) => {
      if (c.req.method === "POST")
        await createPaymentPin(services as Services).verify(c.get("userId"), c.req.header(paymentPinHeader));
      await next();
    });
  const money = () => createMoney(services as Services, logger);
  const profile = (userId: string) => loadMember(services as Services, userId);

  return (
    app
      // Both also ask the provider about payouts that should have finished by now, in case a webhook never came.
      .openapi(routes.summary, async (c) => {
        money().reconcileLater(overdueMs, c.get("userId"));
        return c.json(await money().summary(c.get("userId")), 200);
      })
      .openapi(routes.transactions, async (c) => {
        money().reconcileLater(overdueMs, c.get("userId"));
        return c.json(await money().transactions(c.get("userId"), c.req.valid("query")), 200);
      })
      .openapi(routes.transaction, async (c) =>
        c.json(await money().transaction(c.get("userId"), c.req.valid("param").id), 200),
      )
      .openapi(routes.receipt, async (c) => {
        const { id } = c.req.valid("param");
        const file = await money().receipt(await profile(c.get("userId")), id);
        return c.body(new Uint8Array(file), 200, pdfHeaders(`paysplit-receipt-${id.slice(0, 8)}`));
      })
      .openapi(routes.statement, async (c) => {
        const period = c.req.valid("query");
        await money().reconcile(overdueMs, c.get("userId"));
        const file = await money().statement(await profile(c.get("userId")), period);
        return c.body(
          new Uint8Array(file),
          200,
          pdfHeaders(`paysplit-statement-${period.from}-to-${period.to}`),
        );
      })
      .openapi(routes.runNow, async (c) => {
        await money().runNow(c.get("userId"));
        return c.json(await money().summary(c.get("userId")), 200);
      })
      .openapi(routes.recipient, async (c) =>
        c.json(await money().recipient(c.get("userId"), c.req.valid("query").to), 200),
      )
      .openapi(routes.transfer, async (c) => {
        const { to, money: amount, key } = c.req.valid("json");
        await money().sendToMember(c.get("userId"), { to, key, amountKobo: BigInt(amount.amountMinor) });
        return c.json(await money().summary(c.get("userId")), 200);
      })
      .openapi(routes.move, async (c) => {
        const { walletId, money: amount, key } = c.req.valid("json");
        await money().moveToSalary(c.get("userId"), {
          walletId,
          key,
          amountKobo: BigInt(amount.amountMinor),
        });
        return c.json(await money().summary(c.get("userId")), 200);
      })
      .openapi(routes.testSalary, async (c) => {
        await money().testSalaryLater(
          await profile(c.get("userId")),
          BigInt(c.req.valid("json").money.amountMinor),
        );
        return c.body(null, 202);
      })
      .openapi(routes.notifications, async (c) =>
        c.json({ data: await money().notifications(c.get("userId")), nextCursor: null }, 200),
      )
      .openapi(routes.read, async (c) => {
        await money().markRead(c.get("userId"), c.req.valid("param").id);
        return c.body(null, 204);
      })
      .openapi(routes.readUpTo, async (c) => {
        await money().markReadUpTo(c.get("userId"), c.req.valid("json").upTo);
        return c.body(null, 204);
      })
      .openapi(routes.realtime, async (c) => {
        c.header("Cache-Control", "no-store");
        return c.json(await money().realtime(c.get("userId")), 200);
      })
  );
}

/** Constant time, so the secret can't be guessed letter by letter. */
const matches = (given: string | undefined, secret: string | undefined) => {
  if (!given || !secret) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
};

const FlutterwaveEvent = z.object({
  event: z.string().max(60),
  data: z.object({
    id: z.union([z.number(), z.string()]).transform(String),
    reference: z.string().max(200).default(""),
  }),
});

/** Calls from other systems. Each proves who it is with a secret instead of a member's session. */
export function systemRoutes(services: Services | undefined, env: Env, logger: Logger) {
  const app = new OpenAPIHono();
  const money = () => {
    if (!services) throw new AppError("SERVICE_UNAVAILABLE");
    return createMoney(services, logger);
  };

  app.post("/webhooks/flutterwave", async (c) => {
    if (!matches(c.req.header("verif-hash"), env.FLUTTERWAVE_WEBHOOK_HASH)) {
      if (services)
        logActivity(services, {
          category: "system",
          level: "warning",
          action: "webhook_refused",
          memberId: null,
          detail: "A payment webhook without the right secret hash was refused",
        });
      throw new AppError("UNAUTHENTICATED");
    }
    const payload: unknown = await c.req.json().catch(() => null);
    const parsed = FlutterwaveEvent.safeParse(payload);
    // Signed, but not a message we know: accept it so Flutterwave stops repeating it.
    if (!parsed.success) return c.json({ received: true });
    const { event, data } = parsed.data;
    await money().handleEvent({ type: event, id: data.id, reference: data.reference, payload });
    return c.json({ received: true });
  });

  // Once a day, called by Vercel: catches anything a webhook missed.
  app.get("/jobs/daily-check", async (c) => {
    const secret = env.CRON_SECRET && `Bearer ${env.CRON_SECRET}`;
    if (!matches(c.req.header("Authorization"), secret)) throw new AppError("UNAUTHENTICATED");
    return c.json(await money().dailyCheck());
  });
  return app;
}
