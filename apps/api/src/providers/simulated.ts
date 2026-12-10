import { createHash } from "node:crypto";
import type { PayIn, PaymentProvider, PayoutResult } from "@paysplit/domain";

/**
 * Stands in for the real payment provider in tests and when there is no Flutterwave key.
 * Results are labelled "simulated" wherever they show. Outcomes depend on the destination account number so tests
 * and demos can choose them:
 *   ends in 0001 → the transfer fails (funds go back to the salary account)
 *   ends in 0002 → no answer yet (in_flight); a later lookup finds it succeeded, as a reconciliation would
 *   anything else → succeeds
 * Like a real provider, a repeated reference returns the first result and never pays twice.
 */
export const simulatedOutcomes = { fails: "0001", delayed: "0002" } as const;

const digits = (seed: string, length: number) => {
  const hex = createHash("sha256").update(seed).digest("hex");
  return BigInt(`0x${hex}`).toString().slice(0, length).padStart(length, "0");
};

export function createSimulatedProvider(): PaymentProvider {
  const payouts = new Map<string, { result: PayoutResult; settlesLater: boolean }>();
  const payIns = new Map<string, PayIn>();

  return {
    name: "simulated",

    async createSalaryAccount(input) {
      return {
        // Starts with 99 so it can never be mistaken for a real NUBAN at a real bank.
        accountNumber: `99${digits(input.customerReference, 8)}`,
        bankName: "PaySplit Simulated Bank",
        accountName: `PaySplit/${input.firstName} ${input.lastName}`,
        providerReference: `sim_acct_${digits(input.customerReference, 12)}`,
      };
    },

    async listBanks() {
      return [
        { code: "044", name: "Access Bank" },
        { code: "058", name: "GTBank Plc" },
        { code: "057", name: "Zenith Bank" },
      ];
    },

    async resolveAccount({ accountNumber }) {
      if (!/^\d{10}$/.test(accountNumber)) return null;
      return { accountName: `SIMULATED PAYEE ${accountNumber.slice(-4)}` };
    },

    async startTestPayIn({ reference, amountKobo }) {
      payIns.set(reference, {
        reference,
        providerReference: `sim_pay_${digits(reference, 12)}`,
        amountKobo,
        senderName: "Simulated employer",
        receivedAt: new Date(),
      });
    },

    async findPayIn(by) {
      if ("reference" in by) return payIns.get(by.reference) ?? null;
      return [...payIns.values()].find((p) => p.providerReference === by.id) ?? null;
    },

    listPayIns: async (since) => [...payIns.values()].filter((p) => p.receivedAt >= since),

    payoutReference: (reference) => reference,

    async sendPayout(input) {
      const seen = payouts.get(input.reference);
      if (seen) return seen.result;
      if (input.amountKobo <= 0n) throw new Error("Payout amount must be more than zero.");
      const ending = input.accountNumber.slice(-4);
      const result: PayoutResult = {
        reference: input.reference,
        status:
          ending === simulatedOutcomes.fails
            ? "failed"
            : ending === simulatedOutcomes.delayed
              ? "in_flight"
              : "succeeded",
        providerTransferId: `sim_trf_${digits(input.reference, 12)}`,
        failureReason:
          ending === simulatedOutcomes.fails
            ? "Simulated failure: the receiving account rejected the credit."
            : null,
      };
      payouts.set(input.reference, { result, settlesLater: result.status === "in_flight" });
      return result;
    },

    async findPayout(reference) {
      const seen = payouts.get(reference);
      if (!seen) return null;
      if (seen.settlesLater) {
        seen.result = { ...seen.result, status: "succeeded" };
        seen.settlesLater = false;
      }
      return seen.result;
    },
  };
}
