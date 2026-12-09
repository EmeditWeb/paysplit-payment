import { AppError } from "@paysplit/contracts";
import type { SalaryAccountProvider } from "@paysplit/domain";

/**
 * Flutterwave v3, the salary-account half (proven in the M0 spike): POST /v3/virtual-account-numbers with
 * is_permanent and a BVN or NIN gives an account number that never expires. Flutterwave makes a new account for
 * every call, even with the same tx_ref, so the caller must make sure this runs once per member.
 * Payouts (POST /v3/transfers) arrive with M4.
 */
export function createFlutterwaveAccounts(opts: {
  secretKey: string;
  fetch?: typeof fetch;
}): SalaryAccountProvider {
  const http = opts.fetch ?? fetch;
  return {
    name: "flutterwave",
    async createSalaryAccount(input) {
      const accountName = `PaySplit/${input.firstName} ${input.lastName}`;
      let res: Response;
      try {
        res = await http("https://api.flutterwave.com/v3/virtual-account-numbers", {
          method: "POST",
          headers: { Authorization: `Bearer ${opts.secretKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            email: input.email,
            is_permanent: true,
            [input.identity.method]: input.identity.number,
            tx_ref: `ps-acct-${input.customerReference}`,
            firstname: input.firstName,
            lastname: input.lastName,
            phonenumber: input.phoneNumber,
            narration: accountName,
          }),
          signal: AbortSignal.timeout(20_000),
        });
      } catch {
        throw new AppError("SERVICE_UNAVAILABLE");
      }
      const body = (await res.json().catch(() => ({}))) as {
        data?: { account_number?: string; bank_name?: string; order_ref?: string };
      };
      const d = body.data;
      if (res.status !== 200 || !d?.account_number || !d.bank_name || !d.order_ref)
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
  };
}
