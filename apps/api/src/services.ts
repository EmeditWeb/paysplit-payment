import type {
  NotificationPreferencesPatch,
  OnboardingStage,
  StaffNotification,
  StaffNotifications,
} from "@paysplit/contracts";
import type {
  AuditRow,
  Beneficiary,
  FileRecord,
  KycCheck,
  Member,
  Notification,
  PaymentCardRow,
  SalaryAccountRow,
  SplitRuleRow,
  TwoFactorRow,
  Wallet,
} from "@paysplit/db";
import type {
  BankDirectory,
  CardProvider,
  FaceReader,
  IssuedCard,
  KycStatus,
  LivenessPrompt,
  Payments,
  PayoutResult,
  SalaryAccount,
  SalaryAccountProvider,
  VerificationProvider,
} from "@paysplit/domain";
import type { EmailStore, Mailer } from "./email.js";
import type { IdSecrets } from "./secrets.js";

export type StaffNotificationInput = {
  kind: StaffNotification["kind"];
  memberId: string | null;
  title: string;
  body: string;
};
export type StaffNotificationStore = {
  add(n: StaffNotificationInput): Promise<void>;
  /** The newest 30, each marked read or not for this staff member, and how many of the last 30 days are unread. */
  list(staffId: string): Promise<StaffNotifications>;
  read(staffId: string, id: string): Promise<void>;
  readAll(staffId: string): Promise<void>;
};

export type PaymentPinStore = {
  state(memberId: string): Promise<{ set: boolean; lockedUntil: Date | null }>;
  /** Saves a new PIN and clears any wrong tries or lock. */
  save(memberId: string, pinHash: string): Promise<void>;
  /** Checks a PIN and counts a wrong one, in one locked step, so two tries at once can't both slip through. */
  check(
    memberId: string,
    pinHash: string,
  ): Promise<"ok" | "not_set" | { lockedUntil: Date } | { triesLeft: number }>;
};

/** What the API needs from the outside world. Real implementations live in adapters.ts; tests pass fakes. */
export type ClerkMember = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  publicMetadata: unknown;
};

/** One sign-in. */
export type Session = {
  id: string;
  userId: string;
  /** How long ago the password (or an emailed code) was last given. null when unknown. */
  passwordMinutesAgo: number | null;
};

export type NewAvatar = Omit<FileRecord, "id" | "purpose" | "createdAt">;

export type Services = {
  /** The sign-in behind a session token, or null if the token is missing, expired or forged. */
  verifySession(token: string): Promise<Session | null>;
  getMember(userId: string): Promise<ClerkMember | null>;
  /** Adds one to a counter that starts over after `seconds`. */
  countRequest(key: string, seconds: number): Promise<{ count: number; secondsLeft: number }>;
  /** Mirrors the current photo URL into Clerk so every signed-in page can show it without a database call. */
  setAvatarUrl(userId: string, url: string | null): Promise<void>;
  avatars: {
    find(ownerId: string): Promise<FileRecord | null>;
    save(avatar: NewAvatar): Promise<FileRecord>;
    remove(ownerId: string): Promise<void>;
  };
  /** Where a sign-in came from: browser and device type, and approximate city. Never an IP address. */
  signInPlace(sessionId: string): Promise<{ device: string | null; city: string | null }>;
  /** Mirrors the onboarding stage into Clerk, which the web app reads to lock and unlock features. */
  setOnboarding(userId: string, stage: OnboardingStage): Promise<void>;
  accounts: AccountStore;
  twoFactor: TwoFactorStore;
  paymentPins: PaymentPinStore;
  staffNotifications: StaffNotificationStore;
  admin: AdminStore;
  kyc: KycStore;
  verification: VerificationProvider;
  /** Reads faces and expressions in face check frames. */
  faceReader: FaceReader;
  salaryAccounts: SalaryAccountProvider;
  split: SplitStore;
  money: MoneyStore;
  /** Emails waiting to be sent, and those sent. */
  email: EmailStore;
  /** Null when email isn't set up: emails then wait in the queue. */
  mailer: Mailer | null;
  payments: Payments;
  /**
   * Lets work go on after the answer was sent. On Vercel an instance may otherwise stop with the answer. It must be safe
   * to lose: the daily check finishes whatever a stopped instance left open.
   */
  background(work: Promise<unknown>): void;
  /** Tells a member's open pages, and every open admin page, that something changed. */
  realtime: {
    publish(memberId: string): Promise<void>;
    /** Tells only staff pages, for changes members' own pages don't show, such as a new log entry. */
    publishStaff(): Promise<void>;
    /** Tells every member's open pages at once. */
    publishEveryone(): Promise<void>;
    /** Where this person's browser listens; null when realtime is not set up. "staff" hears about every member. */
    access(id: string, to?: "member" | "staff"): Promise<{ url: string } | null>;
  };
  banks: BankDirectory;
  /** In test mode, an account the bank directory knows; real accounts are not found there. null with live keys. */
  testAccount: { bankCode: string; accountNumber: string } | null;
  cards: CardProvider;
  idSecrets: IdSecrets;
  storage: {
    put(pathname: string, data: Buffer, contentType: string): Promise<{ url: string }>;
    remove(url: string): Promise<void>;
  };
};

export type NewKycCheck = Pick<
  KycCheck,
  | "memberId"
  | "method"
  | "idNumberMasked"
  | "idNumberHash"
  | "idNumberEncrypted"
  | "nameMatched"
  | "status"
  | "reason"
>;

/** The member's own record: their 9-digit account ID and username. */
export type AccountStore = {
  exists(memberId: string): Promise<boolean>;
  /** The member's row, created with a new account ID the first time we see them. */
  ensure(member: ClerkMember): Promise<Member>;
  /** false when someone else has the name. */
  /** The first username is free to choose. After a change, the next one waits 6 months: `lockedUntil` says when. */
  setUsername(memberId: string, username: string): Promise<"saved" | "taken" | { lockedUntil: Date }>;
  /** Changes only the switches given, and returns them all as stored. */
  /** Adds a guide to the seen list once, or with null clears the list so every guide shows again. */
  markGuide(memberId: string, guide: string | null): Promise<void>;
  setNotificationPreferences(memberId: string, patch: NotificationPreferencesPatch): Promise<unknown>;
  /** Which of these usernames someone already has. */
  takenUsernames(usernames: string[]): Promise<string[]>;
  /**
   * After the person's sign-in was deleted. With no money history the member and everything about them is deleted,
   * activity log entries included. With money history, which must be kept, the member is closed instead: their
   * personal details are erased, their rules paused and their sign-in secrets removed. `unknown`: no such member.
   */
  erase(memberId: string): Promise<"deleted" | "closed" | "unknown">;
};

export type KycStore = {
  /** The member row (null until their first visit), their latest check, and their salary account. */
  state(
    memberId: string,
  ): Promise<{ member: Member | null; check: KycCheck | null; account: SalaryAccountRow | null }>;
  /** Creates or updates the member row with their Clerk names and the profile step's country and phone. */
  saveProfile(member: ClerkMember, profile: { country: string; phoneNumber: string }): Promise<void>;
  /** How many checks the member started since a time; limits lookups, which cost money. */
  checksSince(memberId: string, since: Date): Promise<number>;
  /** Is this ID number already approved for a different member? */
  approvedForAnother(idNumberHash: string, memberId: string): Promise<boolean>;
  /** Stores a new check and moves the member to its status, in one transaction. */
  startCheck(check: NewKycCheck): Promise<KycCheck>;
  /** Saves the prompts for the next face check on the check, replacing any unused ones. */
  setChallenge(checkId: string, prompts: LivenessPrompt[], expiresAt: Date): Promise<void>;
  /**
   * Takes the challenge off the check and returns it, in one statement, so it can be answered only once even if two
   * requests race. null if there is none (never issued, or already used).
   */
  takeChallenge(checkId: string): Promise<{ prompts: LivenessPrompt[]; expiresAt: Date } | null>;
  /**
   * Records a face check result on the check and moves the member to the same status, in one transaction.
   * Throws `IdAlreadyApproved` if another member was approved with the same ID number first.
   */
  recordLiveness(
    checkId: string,
    memberId: string,
    result: { attempt: number; lowestMatch: number; status: KycStatus; reason: string | null },
  ): Promise<void>;
  /**
   * Records what staff decided about a member in review, with the audit entry, in one transaction. false when the
   * member is no longer waiting, so two people can't both decide. Throws `IdAlreadyApproved` like `recordLiveness`.
   */
  recordReview(
    checkId: string,
    memberId: string,
    result: { status: "approved" | "rejected" | "action_required"; reason: string | null },
    audit: NewAudit,
  ): Promise<boolean>;
  /**
   * Returns the member's salary account, creating it with `create` if there is none. Holds a lock on the member
   * row for the whole call, so two requests at once can't both create one (Flutterwave doesn't deduplicate).
   */
  provisionAccount(
    memberId: string,
    provider: SalaryAccountProvider["name"],
    create: () => Promise<SalaryAccount>,
  ): Promise<SalaryAccountRow>;
};

export type NewAudit = Pick<AuditRow, "actorId" | "actorName" | "action" | "memberId" | "detail"> &
  Partial<Pick<AuditRow, "category" | "level" | "device" | "city" | "eventId">>;
export type LogFilter = { category: AuditRow["category"] | null; memberId: string | null };
/** Where the next page starts: the last row's time, exactly as the database has it, and its id. */
export type PageAfter = { at: string; id: string };
type Page = { limit: number; after: PageAfter | null };
type PageOf<T> = { rows: T[]; next: PageAfter | null };
export type AdminMemberRow = Pick<
  Member,
  "id" | "accountId" | "username" | "firstName" | "lastName" | "email" | "country" | "kycStatus" | "payday"
> & {
  avatarUrl: string | null;
  expectedSalaryKobo: bigint | null;
  receivedKobo: bigint;
  bankName: string | null;
  lastFour: string | null;
  createdAt: Date;
};

/** What staff see across all members. */
export type AdminStore = {
  summary(): Promise<{ total: number; verified: number; inReview: number; receivedKobo: bigint }>;
  members(
    query: Page & { id?: string; search?: string; status: "all" | "verified" | "unverified" | "review" },
  ): Promise<PageOf<AdminMemberRow>>;
  salaries(page: Page): Promise<
    PageOf<{
      id: string;
      memberId: string;
      memberName: string;
      amountKobo: bigint;
      receivedAt: Date;
      split: {
        status: "pending" | "successful" | "partially_completed" | "failed";
        allocatedKobo: bigint;
      } | null;
    }>
  >;
  auditLog(
    page: Page,
    filter: LogFilter,
  ): Promise<PageOf<Omit<AuditRow, "eventId"> & { memberName: string | null }>>;
  /** Entries in each section over the last 90 days, for the filter chips. */
  logCounts(memberId: string | null): Promise<Record<AuditRow["category"], number>>;
  /** Whether the member signed in from this device and city before, not counting the sign-in with this event id. */
  signedInFromBefore(
    memberId: string,
    place: { device: string | null; city: string | null },
    eventId: string | undefined,
  ): Promise<boolean>;
  /** Deletes entries older than 90 days, except staff actions. Returns how many went. */
  purgeOldLogs(): Promise<number>;
  recordAudit(entry: NewAudit): Promise<void>;
  /**
   * Puts a message in the bell of every open account, with its log entry, in one transaction. Returns how many got
   * it, or null when this message (by the entry's eventId) was already sent.
   */
  announce(
    message: Pick<Notification, "title" | "body" | "link">,
    entry: NewAudit & { eventId: string },
  ): Promise<number | null>;
};

export type WalletWithBalance = Wallet & { balanceKobo: bigint; receivedKobo: bigint; movedBackKobo: bigint };
export type NamedRule = SplitRuleRow & { destinationName: string; allocatedThisMonthKobo: bigint };
type WalletValues = Pick<Wallet, "name" | "category" | "targetKobo" | "accent">;
type BeneficiaryValues = Pick<
  Beneficiary,
  "name" | "resolvedAccountName" | "category" | "bankCode" | "bankName" | "accountNumber" | "narration"
>;
type RuleValues = Pick<
  SplitRuleRow,
  "name" | "walletId" | "beneficiaryId" | "fixedKobo" | "basisPoints" | "priority" | "status"
>;

/** Updates and deletes return false when the member has no such row. */
export type SplitStore = {
  /** The member and which parts of setup exist; null before the profile step. */
  progress(
    memberId: string,
  ): Promise<{ member: Member; hasWallet: boolean; hasBeneficiary: boolean; hasRule: boolean } | null>;
  saveSalarySource(
    memberId: string,
    source: { employerName: string; expectedSalaryKobo: bigint; payday: number },
  ): Promise<void>;
  wallets(memberId: string): Promise<WalletWithBalance[]>;
  createWallet(memberId: string, input: WalletValues): Promise<WalletWithBalance>;
  updateWallet(memberId: string, id: string, input: WalletValues): Promise<boolean>;
  beneficiaries(memberId: string): Promise<Beneficiary[]>;
  createBeneficiary(memberId: string, input: BeneficiaryValues): Promise<Beneficiary>;
  updateBeneficiary(memberId: string, id: string, input: BeneficiaryValues): Promise<boolean>;
  /** In the order a split runs them. */
  rules(memberId: string): Promise<NamedRule[]>;
  /** Returns the new rule's id. Throws `DestinationHasRule` if the wallet or beneficiary already has one. */
  createRule(memberId: string, input: RuleValues): Promise<string>;
  updateRule(
    memberId: string,
    id: string,
    change: Partial<Omit<RuleValues, "walletId" | "beneficiaryId">>,
  ): Promise<boolean>;
  /** Throws `RuleHasHistory` if a split has used the rule. */
  deleteRule(memberId: string, id: string): Promise<boolean>;
  card(memberId: string): Promise<PaymentCardRow | null>;
  /** Saves the member's card, or returns the one they already have. */
  saveCard(
    memberId: string,
    provider: CardProvider["name"],
    cardholderName: string,
    card: IssuedCard,
  ): Promise<PaymentCardRow>;
};

export type SplitPartRow = { type: "wallet" | "beneficiary"; name: string; amountKobo: bigint };
export type Recipient = {
  id: string;
  firstName: string;
  lastName: string;
  username: string | null;
  accountId: string;
};
export type TransactionRow = {
  id: string;
  type: "salary" | "wallet" | "beneficiary" | "transfer";
  title: string;
  category: string;
  /** Positive came into the salary account, negative left it. */
  amountKobo: bigint;
  status: "successful" | "pending" | "failed";
  createdAt: Date;
  /** Splits only: how much of it came out of the salary it split; the rest was already in the salary account. */
  funding?: { fromSalaryKobo: bigint; salaryKobo: bigint } | null;
};
export type OpenPayout = {
  reference: string;
  status: "queued" | "in_flight";
  memberId: string;
  amountKobo: bigint;
  bankCode: string;
  accountNumber: string;
  narration: string;
};
export type MoneySummaryRow = {
  balanceKobo: bigint;
  receivedKobo: bigint;
  distributedKobo: bigint;
  latest: { salaryKobo: bigint; receivedAt: Date; parts: SplitPartRow[] } | null;
  cashFlow: { month: string; walletKobo: bigint; beneficiaryKobo: bigint }[];
  /** What Run Now would pay. */
  runNow: SplitPartRow[];
  /** Beneficiaries Run Now would skip because the amount is under the bank transfer minimum. */
  tooSmall: string[];
};
type EventKey = { provider: Payments["name"]; eventId: string };

/** Every method that moves money does it in one transaction, with the matching ledger entries and bell message. */
export type MoneyStore = {
  /** Credits the salary and splits it. A payment that was already received changes nothing. */
  receiveSalary(payment: {
    memberId: string;
    provider: Payments["name"];
    providerReference: string;
    amountKobo: bigint;
    senderName: string | null;
    receivedAt: Date;
  }): Promise<"received" | "already_received" | "unknown_member">;
  /** Splits what is left of the newest salary. false when no rule has anything to do. */
  runNow(memberId: string): Promise<boolean>;
  salariesSince(memberId: string, since: Date): Promise<number>;
  /** Verified members with a salary account, a payday and an expected salary: the ones a test employer can pay. */
  paydayMembers(): Promise<{ id: string; email: string; payday: number; expectedSalaryKobo: bigint }[]>;
  /** Ledger accounts whose cached balance differs from their postings. Should always be empty. */
  brokenAccounts(): Promise<string[]>;
  /** Each member's money in [from, to): salaries received, moved to wallets, paid to banks, and failed transfers. */
  monthTotals(
    from: Date,
    to: Date,
  ): Promise<
    { memberId: string; receivedKobo: bigint; walletsKobo: bigint; banksKobo: bigint; failed: number }[]
  >;
  /** Payouts with no final answer yet, oldest first. */
  openPayouts(filter: {
    memberId?: string | undefined;
    untouchedSince?: Date | undefined;
  }): Promise<OpenPayout[]>;
  /** Marks a queued payout as being sent. Only one caller gets true. */
  claimPayout(reference: string, provider: Payments["name"]): Promise<boolean>;
  /** Records the final answer; a failed payout goes back to the salary. null if it was already settled. */
  settlePayout(
    reference: string,
    result: Pick<PayoutResult, "providerTransferId" | "failureReason"> & { status: "succeeded" | "failed" },
  ): Promise<{ memberId: string } | null>;
  /** false when the member has no such wallet. Throws `NotEnoughMoney`. The same key never moves money twice. */
  moveToSalary(
    memberId: string,
    input: { walletId: string; amountKobo: bigint; key: string },
  ): Promise<boolean>;
  /** A verified member found by username (any case, with or without "@") or account ID. null if none. */
  findRecipient(to: string): Promise<Recipient | null>;
  /**
   * Moves money between two members' salary accounts in one transaction. Throws `NotEnoughMoney`. The same key never
   * sends twice: a repeat answers "repeat" and moves nothing.
   */
  sendToMember(
    fromId: string,
    input: { toId: string; amountKobo: bigint; key: string },
  ): Promise<"sent" | "repeat">;
  summary(memberId: string): Promise<MoneySummaryRow>;
  transactions(
    memberId: string,
    query: {
      limit: number;
      cursor: [string, string, string] | null;
      id?: string;
      type?: TransactionRow["type"];
      destinationId?: string;
      search?: string;
      since?: Date;
      before?: Date;
    },
  ): Promise<{ rows: TransactionRow[]; next: [string, string, string] | null }>;
  /** Money in and out of the salary account between two times, oldest first, and its balance before them. */
  statement(
    memberId: string,
    period: { since: Date; before: Date; limit: number },
  ): Promise<{ openingKobo: bigint; rows: TransactionRow[] }>;
  notify(memberId: string, n: Pick<Notification, "kind" | "title" | "body" | "link">): Promise<void>;
  notifications(memberId: string): Promise<Notification[]>;
  markRead(memberId: string, id: string): Promise<void>;
  /** Marks this notification and every older one. */
  markReadUpTo(memberId: string, id: string): Promise<void>;
  /** Keeps a webhook. "done" when the same one was already dealt with. */
  recordEvent(event: EventKey & { type: string; payload: unknown }): Promise<"new" | "done">;
  finishEvent(event: EventKey): Promise<void>;
};

export type TwoFactorStore = {
  /** `passed` is true when this session gave a code, or doesn't need to. */
  state(memberId: string, sessionId: string): Promise<{ enabled: boolean; passed: boolean }>;
  find(memberId: string): Promise<TwoFactorRow | null>;
  /** Saves a key that is not on yet, replacing an unfinished one. false when two-factor is already on. */
  begin(memberId: string, secretEncrypted: string): Promise<boolean>;
  /** Turns that key on and lets the session that did it through. false when the key changed or is already on. */
  turnOn(
    memberId: string,
    on: { secretEncrypted: string; step: number; codeHashes: string[]; sessionId: string },
  ): Promise<boolean>;
  /** false when this step, or a later one, was already used. */
  useStep(memberId: string, step: number): Promise<boolean>;
  /** Uses the code up. false when there is no such unused code. */
  useBackupCode(memberId: string, codeHash: string): Promise<boolean>;
  pass(memberId: string, sessionId: string): Promise<void>;
  replaceBackupCodes(memberId: string, codeHashes: string[]): Promise<void>;
  turnOff(memberId: string): Promise<void>;
};

export class NotEnoughMoney extends Error {
  constructor() {
    super("There isn't that much in this wallet.");
    this.name = "NotEnoughMoney";
  }
}

export class DestinationHasRule extends Error {
  constructor() {
    super("This destination already has a split rule. Edit that one instead.");
    this.name = "DestinationHasRule";
  }
}

export class RuleHasHistory extends Error {
  constructor() {
    super("This rule has already run, so it can't be deleted. Pause it instead.");
    this.name = "RuleHasHistory";
  }
}

export class IdAlreadyApproved extends Error {
  constructor() {
    super("This ID number is already verified on another account.");
    this.name = "IdAlreadyApproved";
  }
}
