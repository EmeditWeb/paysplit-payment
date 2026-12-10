/**
 * What PaySplit needs from a payment provider. Flutterwave implements it for real; the simulated provider implements
 * it for tests and for running without a Flutterwave key. The domain never imports a vendor SDK.
 */
export type PayoutResult = {
  reference: string;
  /** in_flight: accepted but not final. A webhook or a later lookup settles it. */
  status: "in_flight" | "succeeded" | "failed";
  providerTransferId: string | null;
  failureReason: string | null;
};

/** A confirmed payment into PaySplit, as the provider reports it. */
export type PayIn = {
  /** The reference PaySplit gave the account or the test payment; it says which member this is for. */
  reference: string;
  /** The provider's own id, unique per payment. */
  providerReference: string;
  amountKobo: bigint;
  senderName: string | null;
  receivedAt: Date;
};

export type SalaryAccount = {
  accountNumber: string;
  bankName: string;
  accountName: string;
  providerReference: string;
};

export type Bank = { code: string; name: string };

/** The part of a provider that knows banks: the list, and whose account a number is. */
export type BankDirectory = Pick<PaymentProvider, "name" | "listBanks" | "resolveAccount">;

/** The part of a provider that issues salary accounts. */
export type SalaryAccountProvider = Pick<PaymentProvider, "name" | "createSalaryAccount">;

/** The part of a provider that moves money. */
export type Payments = Pick<
  PaymentProvider,
  "name" | "findPayIn" | "listPayIns" | "startTestPayIn" | "sendPayout" | "findPayout" | "payoutReference"
>;

export interface PaymentProvider {
  /** "simulated" is shown in the product wherever its results appear, so nobody mistakes them for real payouts. */
  readonly name: "flutterwave" | "simulated";

  /**
   * A permanent account number for the member's salary. Needs a verified BVN or NIN. Not idempotent at Flutterwave
   * (the same reference twice makes two accounts), so callers must make sure it runs once per member.
   */
  createSalaryAccount(input: {
    customerReference: string;
    email: string;
    firstName: string;
    lastName: string;
    identity: { method: "bvn" | "nin"; number: string };
    phoneNumber: string;
  }): Promise<SalaryAccount>;

  listBanks(): Promise<Bank[]>;

  /** The name the bank holds for an account number, or null when there is no such account. */
  resolveAccount(input: { bankCode: string; accountNumber: string }): Promise<{ accountName: string } | null>;

  /** A successful payment in, looked up by our reference or the provider's id. null until it has succeeded. */
  findPayIn(by: { reference: string } | { id: string }): Promise<PayIn | null>;

  /** Every successful payment in since a day, to catch any whose webhook never arrived. */
  listPayIns(since: Date): Promise<PayIn[]>;

  /** Test mode only: pays in a salary with no real money. Missing when the provider is live. */
  startTestPayIn?(input: { reference: string; email: string; amountKobo: bigint }): Promise<void>;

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

  /** Our reference for a payout, from the one the provider uses in its webhooks. */
  payoutReference(providerReference: string): string;
}
