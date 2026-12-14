import {
  type BeneficiaryView,
  type MoneySummary,
  type NotificationPreferences,
  type NotificationPreferencesPatch,
  type PaymentPinState,
  paymentPinHeader,
  type RealtimeAccess,
  type ResolvedAccount,
  type SetupState,
  type SplitRuleView,
  type TransactionView,
  type TransferRecipient,
  type WalletView,
} from "@paysplit/contracts";
import type { Money } from "@paysplit/ui";
import { call, download, json } from "./api";

type Token = string | null;
export type WalletDraft = { name: string; category: string; target: Money | null; accent: string };
export type PayeeDraft = {
  bankCode: string;
  accountNumber: string;
  category: string;
  narration: string | null;
  /** From the lookup the member confirmed, so saving doesn't look the account up again. */
  lookupToken?: string;
};
export type RuleDraft = {
  name: string;
  destination: { type: "wallet" | "beneficiary"; id: string };
  allocation: { money: Money } | { basisPoints: number };
  priority: number;
};

/** Creates, or saves over an existing row when there is an id. */
const save = <T>(token: Token, path: string, body: unknown, id?: string) =>
  call<T>(token, id ? `${path}/${id}` : path, json(id ? "PUT" : "POST", body));

export const saveUsername = (token: Token, username: string) =>
  call<{ username: string }>(token, "/v1/me/username", json("PUT", { username }));

export const savePreferences = (token: Token, patch: NotificationPreferencesPatch) =>
  call<NotificationPreferences>(token, "/v1/me/notification-preferences", json("PATCH", patch));

/** Money leaving the account carries the payment PIN in a header, never in the address. */
const withPin = (init: RequestInit, pin: string): RequestInit => ({
  ...init,
  headers: { ...(init.headers as Record<string, string>), [paymentPinHeader]: pin },
});

export const pinApi = {
  state: (token: Token) => call<PaymentPinState>(token, "/v1/payment-pin"),
  set: (token: Token, pin: string) => call<null>(token, "/v1/payment-pin", json("PUT", { pin })),
};

export const moneyApi = {
  receipt: (token: Token, transaction: { id: string; reference: string }) =>
    download(
      token,
      `/v1/transactions/${transaction.id}/receipt`,
      `paysplit-receipt-${transaction.reference}.pdf`,
    ),
  statement: (token: Token, from: string, to: string) =>
    download(token, `/v1/statements?from=${from}&to=${to}`, `paysplit-statement-${from}-to-${to}.pdf`),
  testSalary: (token: Token, money: Money) => call<null>(token, "/v1/test-salaries", json("POST", { money })),
  runNow: (token: Token, pin: string) =>
    call<MoneySummary>(token, "/v1/split-runs", { method: "POST", headers: { [paymentPinHeader]: pin } }),
  move: (token: Token, input: { walletId: string; money: Money; key: string }, pin: string) =>
    call<MoneySummary>(token, "/v1/wallet-moves", withPin(json("POST", input), pin)),
  summary: (token: Token) => call<MoneySummary>(token, "/v1/money/summary"),
  recipient: (token: Token, to: string) =>
    call<TransferRecipient>(token, `/v1/transfer-recipients?to=${encodeURIComponent(to)}`),
  sendToMember: (token: Token, input: { to: string; money: Money; key: string }, pin: string) =>
    call<MoneySummary>(token, "/v1/transfers", withPin(json("POST", input), pin)),
  transactions: (token: Token, query: URLSearchParams) =>
    call<{ data: TransactionView[]; nextCursor: string | null }>(token, `/v1/transactions?${query}`),
  readNotification: (token: Token, id: string) =>
    call<null>(token, `/v1/notifications/${id}/read`, { method: "POST" }),
  readNotifications: (token: Token, upTo: string) =>
    call<null>(token, "/v1/notifications/read", json("POST", { upTo })),
  realtime: (token: Token) => call<RealtimeAccess>(token, "/v1/realtime"),
};

export const splitApi = {
  salarySource: (token: Token, input: { employerName: string; monthlySalary: Money; payday: number }) =>
    call<SetupState>(token, "/v1/setup/salary-source", json("PUT", input)),
  wallet: (token: Token, draft: WalletDraft, id?: string) =>
    save<WalletView>(token, "/v1/wallets", draft, id),
  resolve: (token: Token, draft: PayeeDraft) =>
    call<ResolvedAccount>(token, "/v1/beneficiaries/resolve", json("POST", draft)),
  beneficiary: (token: Token, draft: PayeeDraft, id?: string) =>
    save<BeneficiaryView>(token, "/v1/beneficiaries", draft, id),
  rule: (token: Token, draft: RuleDraft) =>
    call<SplitRuleView>(token, "/v1/split-rules", json("POST", draft)),
  editRule: (token: Token, id: string, patch: Pick<RuleDraft, "name" | "allocation" | "priority">) =>
    call<SplitRuleView>(token, `/v1/split-rules/${id}`, json("PATCH", patch)),
  deleteRule: (token: Token, id: string) => call<void>(token, `/v1/split-rules/${id}`, { method: "DELETE" }),
  ruleStatus: (token: Token, id: string, status: "active" | "paused") =>
    call<SplitRuleView>(token, `/v1/split-rules/${id}`, json("PATCH", { status })),
  cardNumber: (token: Token) => call<{ number: string }>(token, "/v1/card/number"),
};
