import { AppError } from "@paysplit/contracts";
import type { Bank, PayIn, PaymentProvider, PayoutResult } from "@paysplit/domain";

/** Flutterwave's published test account; the sandbox finds it and a few like it, but no real accounts. */
export const flutterwaveTestAccount = { bankCode: "044", accountNumber: "0690000031" } as const;
const bankListMs = 60 * 60 * 1000;

/**
 * Flutterwave v3: salary accounts, the bank directory, pay-ins and payouts.
 *   POST /virtual-account-numbers with is_permanent and a BVN or NIN gives an account number that never expires.
 *     Flutterwave makes a new account for every call, even with the same tx_ref, so the caller must make sure this
 *     runs once per member.
 *   GET  /banks/NG lists about 600 banks; kept for an hour because it hardly ever changes.
 *   POST /accounts/resolve gives the name on an account, or 400 when there is no such account.
 *   GET  /transactions/{id}/verify and /transactions/verify_by_reference give a payment in, or 400 when there is none.
 *   POST /transfers queues a payout. It refuses a reference it has seen, so a retry can't pay twice.
 * In test mode nothing is really sent: a reference ending in `_PMCKDU_1` makes the transfer succeed after a minute.
 */
export function createFlutterwave(opts: {
  secretKey: string;
  fetch?: typeof fetch;
  /** Used only to send payouts, which Flutterwave accepts from listed addresses alone. */
  payoutFetch?: typeof fetch | undefined;
  now?: () => number;
}): PaymentProvider {
  const http = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const testMode = opts.secretKey.startsWith("FLWSECK_TEST-");
  const testSuffix = "_PMCKDU_1";
  const sentAs = (reference: string) => (testMode ? reference + testSuffix : reference);
  let bankList: { banks: Bank[]; at: number } | null = null;

  async function call<T>(method: "GET" | "POST", path: string, body?: unknown, via = http) {
    const res = await via(`https://api.flutterwave.com/v3${path}`, {
      method,
      headers: { Authorization: `Bearer ${opts.secretKey}`, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => {
      throw new AppError("SERVICE_UNAVAILABLE");
    });
    const answer = (await res.json().catch(() => ({}))) as {
      data?: T | null;
      message?: string;
      meta?: { page_info?: { total_pages?: number } };
    };
    return { status: res.status, data: answer.data, message: answer.message ?? "", meta: answer.meta };
  }

  type Transaction = {
    id?: number;
    tx_ref?: string;
    amount?: number;
    currency?: string;
    status?: string;
    created_at?: string;
    meta?: { originatorname?: string } | null;
  };
  /** null unless the money really arrived, in naira. */
  const payIn = (t: Transaction): PayIn | null =>
    t.status === "successful" && t.currency === "NGN" && t.id && t.tx_ref && t.amount
      ? {
          reference: t.tx_ref,
          providerReference: String(t.id),
          amountKobo: BigInt(Math.round(t.amount * 100)),
          senderName: t.meta?.originatorname?.trim() || null,
          receivedAt: t.created_at ? new Date(t.created_at) : new Date(now()),
        }
      : null;

  type Transfer = { id?: number; reference?: string; status?: string; complete_message?: string };
  const payout = (reference: string, t: Transfer): PayoutResult => ({
    reference,
    status: t.status === "SUCCESSFUL" ? "succeeded" : t.status === "FAILED" ? "failed" : "in_flight",
    providerTransferId: t.id === undefined ? null : String(t.id),
    failureReason: t.status === "FAILED" ? t.complete_message || "Transfer failed" : null,
  });

  return {
    name: "flutterwave",
    async createSalaryAccount(input) {
      const accountName = `PaySplit/${input.firstName} ${input.lastName}`;
      const { status, data: d } = await call<{
        account_number?: string;
        bank_name?: string;
        order_ref?: string;
      }>("POST", "/virtual-account-numbers", {
        email: input.email,
        is_permanent: true,
        [input.identity.method]: input.identity.number,
        tx_ref: `ps-acct-${input.customerReference}`,
        firstname: input.firstName,
        lastname: input.lastName,
        phonenumber: input.phoneNumber,
        narration: accountName,
      });
      if (status !== 200 || !d?.account_number || !d.bank_name || !d.order_ref)
        throw new AppError("SERVICE_UNAVAILABLE", {
          message: "We couldn't create your salary account yet. We'll keep trying.",
        });
      return {
        accountNumber: d.account_number,
        bankName: d.bank_name,
        accountName,
        providerReference: d.order_ref,
      };
    },

    async listBanks() {
      if (bankList && now() - bankList.at < bankListMs) return bankList.banks;
      const { status, data } = await call<Bank[]>("GET", "/banks/NG");
      if (status !== 200 || !data?.length)
        throw new AppError("SERVICE_UNAVAILABLE", {
          message: "We couldn't load the list of banks. Please try again shortly.",
        });
      bankList = { banks: data.map(({ code, name }) => ({ code, name: name.trim() })), at: now() };
      return bankList.banks;
    },

    async resolveAccount({ bankCode, accountNumber }) {
      const { status, data } = await call<{ account_name?: string }>("POST", "/accounts/resolve", {
        account_bank: bankCode,
        account_number: accountNumber,
      });
      if (status === 400) return null;
      if (status !== 200 || !data?.account_name)
        throw new AppError("SERVICE_UNAVAILABLE", {
          message: "We couldn't check that account. Please try again shortly.",
        });
      return { accountName: data.account_name };
    },

    async findPayIn(by) {
      const { status, data } = await call<Transaction>(
        "GET",
        "id" in by
          ? `/transactions/${encodeURIComponent(by.id)}/verify`
          : `/transactions/verify_by_reference?tx_ref=${encodeURIComponent(by.reference)}`,
      );
      if (status === 400 || status === 404) return null;
      if (status !== 200 || !data) throw new AppError("SERVICE_UNAVAILABLE");
      return payIn(data);
    },

    async listPayIns(since) {
      const day = (d: Date) => d.toISOString().slice(0, 10);
      const found: PayIn[] = [];
      for (let page = 1, pages = 1; page <= pages; page++) {
        const { status, data, meta } = await call<Transaction[]>(
          "GET",
          `/transactions?from=${day(since)}&to=${day(new Date(now() + 86_400_000))}&status=successful&page=${page}`,
        );
        if (status !== 200 || !data) throw new AppError("SERVICE_UNAVAILABLE");
        pages = meta?.page_info?.total_pages ?? 1;
        found.push(...data.map(payIn).filter((p) => p !== null));
      }
      return found;
    },

    ...(testMode
      ? {
          async startTestPayIn(input: { reference: string; email: string; amountKobo: bigint }) {
            const { status } = await call("POST", "/charges?type=bank_transfer", {
              tx_ref: input.reference,
              amount: Number(input.amountKobo) / 100,
              currency: "NGN",
              email: input.email,
              narration: "PaySplit test salary",
            });
            if (status !== 200)
              throw new AppError("SERVICE_UNAVAILABLE", {
                message: "Flutterwave couldn't send the test salary. Please try again shortly.",
              });
          },
        }
      : {}),

    async sendPayout(input) {
      const transfer = {
        account_bank: input.bankCode,
        account_number: input.accountNumber,
        amount: Number(input.amountKobo) / 100,
        currency: "NGN",
        narration: input.narration,
        reference: sentAs(input.reference),
      };
      const { status, data, message } = await call<Transfer>(
        "POST",
        "/transfers",
        transfer,
        opts.payoutFetch ?? http,
      );
      if (status === 200 && data) return payout(input.reference, data);
      if (status === 400) {
        // Already sent: a lookup or the webhook will say how it ended.
        if (/already exists/i.test(message)) return payout(input.reference, {});
        return payout(input.reference, { status: "FAILED", complete_message: message });
      }
      // Anything else might still have been accepted, so it stays open and is checked again.
      throw new AppError("SERVICE_UNAVAILABLE");
    },

    async findPayout(reference) {
      const { status, data } = await call<Transfer[]>(
        "GET",
        `/transfers?reference=${encodeURIComponent(sentAs(reference))}`,
      );
      if (status !== 200 || !data) throw new AppError("SERVICE_UNAVAILABLE");
      const found = data.find((t) => t.reference === sentAs(reference));
      return found ? payout(reference, found) : null;
    },

    payoutReference: (reference) =>
      testMode && reference.endsWith(testSuffix) ? reference.slice(0, -testSuffix.length) : reference,
  };
}
