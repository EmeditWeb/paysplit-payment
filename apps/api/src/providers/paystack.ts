import { AppError } from "@paysplit/contracts";
import type { Bank, BankDirectory } from "@paysplit/domain";

const bankListMs = 24 * 60 * 60 * 1000;

/** A bank's name reduced to what tells banks apart, so "GTBank Plc" and "Guaranty Trust Bank" can meet. */
const nameKey = (name: string) => {
  const key = name
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(
      /\b(plc|limited|ltd|nigeria|nig|bank|banks|microfinance|mfb|mfbank|digital|services|merchant|company|of|the|and|psb|nigerian)\b/g,
      " ",
    )
    .replace(/\s+/g, "");
  return aliases[key] ?? key;
};
const aliases: Record<string, string> = {
  gtbank: "guarantytrust",
  stanbic: "stanbicibtc",
  unitedforafrica: "uba",
  providusbank: "providus",
};

/**
 * Looks up the name on a bank account with Paystack, and everything else with the main provider. Paystack's
 * GET /bank/resolve is free, and in test mode it finds real Nigerian accounts, which Flutterwave's sandbox can't.
 *
 * The bank list and the code saved with a beneficiary stay the main provider's, because that provider sends the money.
 * The two providers give some banks different codes (OPay is 100004 at Flutterwave and 999992 at Paystack), and a few
 * codes even mean different banks, so a bank is matched by name, never by code alone. When Paystack has no answer (a
 * bank that doesn't match exactly one Paystack bank, an account it can't find, or a failure), the main provider's
 * lookup is used. Paystack's test mode allows only 3 real-account lookups a day ("Test mode daily limit of 3 live
 * bank resolves exceeded", HTTP 429); after that every lookup falls back.
 */
export function withPaystackLookup(
  main: BankDirectory,
  opts: { secretKey: string; fetch?: typeof fetch; now?: () => number; onFallback?: (why: string) => void },
): BankDirectory {
  const http = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  let paystackBanks: { byName: Map<string, Bank[]>; at: number } | null = null;

  async function paystackCode(bank: Bank) {
    if (!paystackBanks || now() - paystackBanks.at > bankListMs) {
      const res = await http("https://api.paystack.co/bank?country=nigeria&perPage=500", {
        headers: { Authorization: `Bearer ${opts.secretKey}` },
        signal: AbortSignal.timeout(8000),
      });
      const body = (await res.json().catch(() => null)) as { data?: Bank[] } | null;
      if (!res.ok || !body?.data?.length) throw new Error(`Paystack bank list answered ${res.status}`);
      const byName = new Map<string, Bank[]>();
      for (const b of body.data) {
        const key = nameKey(b.name);
        if (key) byName.set(key, [...(byName.get(key) ?? []), { code: b.code, name: b.name }]);
      }
      paystackBanks = { byName, at: now() };
    }
    const named = paystackBanks.byName.get(nameKey(bank.name)) ?? [];
    // Two Paystack banks with this name (Access has two): only the one with the same code is surely the same bank.
    const picked = named.length === 1 ? named : named.filter((b) => b.code === bank.code);
    return picked.length === 1 ? (picked[0] as Bank).code : null;
  }

  return {
    name: main.name,
    listBanks: () => main.listBanks(),
    async resolveAccount(input) {
      const bank = (await main.listBanks()).find((b) => b.code === input.bankCode);
      let usedUp = false;
      try {
        const code = bank ? await paystackCode(bank) : null;
        if (code) {
          const res = await http(
            `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(input.accountNumber)}&bank_code=${encodeURIComponent(code)}`,
            { headers: { Authorization: `Bearer ${opts.secretKey}` }, signal: AbortSignal.timeout(8000) },
          );
          const body = (await res.json().catch(() => null)) as {
            status?: boolean;
            message?: string;
            data?: { account_name?: string };
          } | null;
          if (res.ok && body?.data?.account_name) return { accountName: body.data.account_name };
          // Not found at Paystack can still be one of the main provider's test accounts, so that is asked next.
          // Anything else (in test mode, a daily limit of 3 real-account lookups) is logged before falling back.
          if (!(res.status === 422 && /could not resolve/i.test(body?.message ?? "")))
            opts.onFallback?.(`Paystack answered ${res.status}: ${body?.message ?? "no message"}`);
          usedUp = res.status === 429 && /daily limit/i.test(body?.message ?? "");
        }
      } catch (err) {
        opts.onFallback?.(err instanceof Error ? err.message : "Paystack didn't answer");
      }
      const found = await main.resolveAccount(input);
      if (!found && usedUp)
        throw new AppError("VALIDATION_FAILED", {
          details: [
            {
              field: "accountNumber",
              message:
                "Real-account checks are used up for today in test mode. Try again tomorrow, or use the test account.",
            },
          ],
        });
      return found;
    },
  };
}
