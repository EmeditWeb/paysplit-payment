import { z } from "zod";
import { Money } from "./common.js";
import { PositiveMoney } from "./split.js";

/** Money that has moved: salaries in, splits out, and what is left. */

export const transactionTypes = ["salary", "wallet", "beneficiary", "transfer"] as const;
export const TransactionView = z.object({
  id: z.uuid(),
  reference: z.string(),
  type: z.enum(transactionTypes),
  /** Who it came from, or where it went. */
  title: z.string(),
  category: z.string(),
  /** Positive came into the salary account, negative left it. */
  money: Money,
  status: z.enum(["successful", "pending", "failed"]),
  /** What happened: why a payout failed, or where a split's money came from. */
  reason: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type TransactionView = z.infer<typeof TransactionView>;

/** A calendar day in Nigeria, such as 2026-12-10. */
const Day = z.iso.date("Choose a date.");

/** The days a statement covers, both included. */
export const StatementQuery = z
  .object({ from: Day, to: Day })
  .refine((q) => q.from <= q.to, { path: ["to"], message: "The end date is before the start date." })
  .refine((q) => Date.parse(q.to) - Date.parse(q.from) <= 366 * 86_400_000, {
    path: ["from"],
    message: "Choose a year or less.",
  });

export const TransactionQuery = z.object({
  from: Day.optional(),
  to: Day.optional(),
  type: z.enum(transactionTypes).optional(),
  /** Only money to or from this wallet or beneficiary. */
  destinationId: z.uuid().optional(),
  search: z.string().trim().max(60).optional(),
  cursor: z.string().max(200).optional(),
});

const SplitPart = z.object({
  type: z.enum(["wallet", "beneficiary"]),
  name: z.string(),
  money: Money,
  basisPoints: z.number().int(),
});

export const MoneySummary = z.object({
  /** In the salary account and not yet split. */
  balance: Money,
  /** Everything that ever came in, and everything rules have sent on. */
  received: Money,
  distributed: Money,
  /** The newest salary and where it went. null until the first one arrives. */
  latest: z
    .object({
      salary: Money,
      allocated: Money,
      remaining: Money,
      receivedAt: z.iso.datetime(),
      parts: z.array(SplitPart),
    })
    .nullable(),
  /** The last six months, oldest first. Empty until money has moved. */
  cashFlow: z.array(z.object({ month: z.iso.date(), wallet: Money, beneficiary: Money })),
  /**
   * What Run Now would do: active rules that have not yet paid out of the newest salary. It takes from what is left of
   * that salary first; fromBalance is the part that would come from older money already in the salary account.
   * tooSmall names the beneficiaries it would skip because the amount is under the bank transfer minimum.
   */
  runNow: z.object({
    total: Money,
    fromSalary: Money,
    fromBalance: Money,
    parts: z.array(SplitPart),
    tooSmall: z.array(z.string()),
  }),
});
export type MoneySummary = z.infer<typeof MoneySummary>;

export const NotificationView = z.object({
  id: z.uuid(),
  kind: z.enum(["salary", "transfer", "failed", "account"]),
  title: z.string(),
  body: z.string(),
  /** The page in the web app it is about. */
  link: z.string(),
  read: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type NotificationView = z.infer<typeof NotificationView>;

/** The newest notification the member could see, so one that arrives meanwhile stays unread. */
export const ReadNotificationsInput = z.object({ upTo: z.uuid() });

export const TestSalaryInput = z.object({
  /** At most five million naira, so a typo can't fill the demo with nonsense. */
  money: PositiveMoney.refine((m) => m.amountMinor >= 10_000, "Send at least ₦100.").refine(
    (m) => m.amountMinor <= 500_000_000,
    "Send ₦5,000,000 or less.",
  ),
});
/** "@ada", "ada" or a 9-digit PaySplit account ID. */
const Recipient = z
  .string()
  .trim()
  .min(3, "Enter a username or account ID.")
  .max(21, "Enter a username or account ID.");

export const TransferRecipientQuery = z.object({ to: Recipient });

/** Who the money will go to, shown as the sender types, like the name a bank shows for an account number. */
export const TransferRecipient = z.object({
  name: z.string(),
  username: z.string().nullable(),
  accountId: z.string(),
});
export type TransferRecipient = z.infer<typeof TransferRecipient>;

export const TransferInput = z.object({
  to: Recipient,
  money: PositiveMoney,
  /** Made once per form; sending the same key again never sends the money twice. */
  key: z.uuid(),
});
export type TransferInput = z.infer<typeof TransferInput>;

export const WalletMoveInput = z.object({
  walletId: z.uuid(),
  money: PositiveMoney,
  /** Made once per form; sending the same key again never moves the money twice. */
  key: z.uuid(),
});

/** Where to listen for "something changed" messages. null when realtime is not set up. */
export const RealtimeAccess = z.object({ url: z.url() }).nullable();
export type RealtimeAccess = z.infer<typeof RealtimeAccess>;
