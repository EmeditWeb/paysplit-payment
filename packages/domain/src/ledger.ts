import { DomainError } from "./errors.js";

/**
 * Ledger accounts are named by key, e.g. `salary:<userId>`. Postings are signed: positive is a debit, negative is
 * a credit. Every journal entry's postings sum to exactly zero (the database enforces this too).
 *
 * Member money (salary, wallets) and money on its way out (payout_in_flight) are what we owe, so they are
 * credit-normal: a credit raises their balance. provider_clearing is the money actually held at the payment provider,
 * so it is debit-normal.
 */
export const accounts = {
  salary: (userId: string) => `salary:${userId}`,
  wallet: (walletId: string) => `wallet:${walletId}`,
  payoutInFlight: "system:payout_in_flight",
  providerClearing: "system:provider_clearing",
} as const;

export type AccountKind = "salary" | "wallet" | "payout_in_flight" | "provider_clearing";

export function accountKind(key: string): AccountKind {
  if (key.startsWith("salary:")) return "salary";
  if (key.startsWith("wallet:")) return "wallet";
  if (key === accounts.payoutInFlight) return "payout_in_flight";
  if (key === accounts.providerClearing) return "provider_clearing";
  throw new DomainError("UNBALANCED_ENTRY", `Unknown ledger account ${key}.`);
}

/** Turns the raw sum of postings (debits minus credits) into the balance a person would expect to see. */
export function displayBalance(key: string, netDebitKobo: bigint): bigint {
  return accountKind(key) === "provider_clearing" ? netDebitKobo : -netDebitKobo;
}

export type Posting = { account: string; amountKobo: bigint };

export type JournalKind =
  | "salary_received"
  | "allocate_to_wallet"
  | "reserve_payout"
  | "settle_payout"
  | "reverse_payout"
  | "wallet_to_salary"
  | "member_transfer";

export type JournalEntry = Readonly<{
  /** Unique per entry; posting the same reference twice is how a retry is detected. */
  reference: string;
  kind: JournalKind;
  postings: readonly Readonly<Posting>[];
}>;

/** Builds an entry and refuses anything that does not balance. */
export function journal(reference: string, kind: JournalKind, postings: Posting[]): JournalEntry {
  if (!reference) throw new DomainError("UNBALANCED_ENTRY", "An entry needs a reference.");
  if (postings.length < 2) throw new DomainError("UNBALANCED_ENTRY", "An entry needs at least two postings.");
  if (postings.some((p) => p.amountKobo === 0n))
    throw new DomainError("UNBALANCED_ENTRY", "A posting cannot be zero.");
  const sum = postings.reduce((total, p) => total + p.amountKobo, 0n);
  if (sum !== 0n) throw new DomainError("UNBALANCED_ENTRY", `Postings sum to ${sum}, not zero.`);
  return Object.freeze({
    reference,
    kind,
    postings: Object.freeze(postings.map((p) => Object.freeze({ ...p }))),
  });
}

function positive(amountKobo: bigint) {
  if (amountKobo <= 0n) throw new DomainError("INVALID_AMOUNT", "Amount must be more than zero.");
  return amountKobo;
}

/** Each money movement PaySplit makes, as a balanced entry. */
export const entries = {
  /** A confirmed salary pay-in: the provider now holds the money, and we owe it to the member. */
  salaryReceived: (o: { reference: string; userId: string; amountKobo: bigint }) =>
    journal(o.reference, "salary_received", [
      { account: accounts.providerClearing, amountKobo: positive(o.amountKobo) },
      { account: accounts.salary(o.userId), amountKobo: -o.amountKobo },
    ]),

  /** Salary account to a wallet. Wallets are internal, so no money leaves the provider. */
  allocateToWallet: (o: { reference: string; userId: string; walletId: string; amountKobo: bigint }) =>
    journal(o.reference, "allocate_to_wallet", [
      { account: accounts.salary(o.userId), amountKobo: positive(o.amountKobo) },
      { account: accounts.wallet(o.walletId), amountKobo: -o.amountKobo },
    ]),

  /** Before a transfer is sent, its amount leaves the salary account so it can't be spent twice. */
  reservePayout: (o: { reference: string; userId: string; amountKobo: bigint }) =>
    journal(o.reference, "reserve_payout", [
      { account: accounts.salary(o.userId), amountKobo: positive(o.amountKobo) },
      { account: accounts.payoutInFlight, amountKobo: -o.amountKobo },
    ]),

  /** The provider confirmed the transfer: the money has left. */
  settlePayout: (o: { reference: string; amountKobo: bigint }) =>
    journal(o.reference, "settle_payout", [
      { account: accounts.payoutInFlight, amountKobo: positive(o.amountKobo) },
      { account: accounts.providerClearing, amountKobo: -o.amountKobo },
    ]),

  /** The transfer failed: the reserved amount goes back to the salary account. */
  reversePayout: (o: { reference: string; userId: string; amountKobo: bigint }) =>
    journal(o.reference, "reverse_payout", [
      { account: accounts.payoutInFlight, amountKobo: positive(o.amountKobo) },
      { account: accounts.salary(o.userId), amountKobo: -o.amountKobo },
    ]),

  /** A member moves money from a wallet back to their salary account. */
  walletToSalary: (o: { reference: string; userId: string; walletId: string; amountKobo: bigint }) =>
    journal(o.reference, "wallet_to_salary", [
      { account: accounts.wallet(o.walletId), amountKobo: positive(o.amountKobo) },
      { account: accounts.salary(o.userId), amountKobo: -o.amountKobo },
    ]),
  /** One member sends money to another, from salary account to salary account. Nothing leaves PaySplit. */
  memberTransfer: (o: { reference: string; fromId: string; toId: string; amountKobo: bigint }) => {
    if (o.fromId === o.toId)
      throw new DomainError("INVALID_RULE", "A member can't send money to themselves.");
    return journal(o.reference, "member_transfer", [
      { account: accounts.salary(o.fromId), amountKobo: positive(o.amountKobo) },
      { account: accounts.salary(o.toId), amountKobo: -o.amountKobo },
    ]);
  },
};

/** Net debits per account across many entries; the basis for balances and for reconciliation. */
export function netDebits(journalEntries: readonly JournalEntry[]): Map<string, bigint> {
  const totals = new Map<string, bigint>();
  for (const entry of journalEntries)
    for (const p of entry.postings) totals.set(p.account, (totals.get(p.account) ?? 0n) + p.amountKobo);
  return totals;
}
