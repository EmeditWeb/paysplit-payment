/**
 * What PaySplit needs from a payment provider. Flutterwave implements it for real; the simulated provider implements
 * it for tests and demos while Flutterwave transfers are not enabled. The domain never imports a vendor SDK.
 */
export type PayoutResult = {
  reference: string;
  /** in_flight: accepted but not final. A webhook or a later lookup settles it. */
  status: "in_flight" | "succeeded" | "failed";
  providerTransferId: string | null;
  failureReason: string | null;
};

export interface PaymentProvider {
  /** "simulated" is shown in the product wherever its results appear, so nobody mistakes them for real payouts. */
  readonly name: "flutterwave" | "simulated";

  createSalaryAccount(input: {
    customerReference: string;
    email: string;
    firstName: string;
    lastName: string;
    bvn: string;
    phoneNumber: string;
  }): Promise<{ accountNumber: string; bankName: string; accountName: string; providerReference: string }>;

  resolveAccount(input: { bankCode: string; accountNumber: string }): Promise<{ accountName: string } | null>;

  /** Must be idempotent on `reference`: sending the same reference twice never pays twice. */
  sendPayout(input: {
    reference: string;
    bankCode: string;
    accountNumber: string;
    amountKobo: bigint;
    narration: string;
  }): Promise<PayoutResult>;

  /** null when the provider has never seen the reference, which makes a resend with the same reference safe. */
  findPayout(reference: string): Promise<PayoutResult | null>;
}
