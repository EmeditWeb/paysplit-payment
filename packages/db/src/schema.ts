import { kycStatuses } from "@paysplit/domain";
import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Every file a member uploads. The bytes live in object storage (Vercel Blob); this row is the record of it:
 * where it is, what it is, and how big it was before and after we compressed it.
 * ownerId is the Clerk user id (the same id as members.id).
 */
export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id").notNull(),
    purpose: text("purpose", { enum: ["avatar"] }).notNull(),
    url: text("url").notNull(),
    pathname: text("pathname").notNull(),
    contentType: text("content_type").notNull(),
    originalBytes: integer("original_bytes").notNull(),
    bytes: integer("bytes").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    sha256: text("sha256").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // One profile photo per member; replacing it updates the row.
  (t) => [uniqueIndex("files_one_avatar_per_owner").on(t.ownerId).where(sql`${t.purpose} = 'avatar'`)],
);

export type FileRecord = typeof files.$inferSelect;

// ---------------------------------------------------------------------------------------------------------------
// Milestone 1: members, destinations, rules, runs and the double-entry ledger.
// Money is always bigint kobo. Percentages are basis points. Ids for members are Clerk user ids.
// ---------------------------------------------------------------------------------------------------------------

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const kobo = (name: string) => bigint(name, { mode: "bigint" });

/** One row per member, created the first time the API sees their Clerk user. */
export const members = pgTable(
  "members",
  {
    id: text("id").primaryKey(),
    /** The short number members see and quote. Random, so it gives away neither other members nor how many there are. */
    accountId: text("account_id")
      .notNull()
      .default(sql`(100000000 + floor(random() * 900000000))::bigint::text`),
    /** Chosen by the member, always lowercase. */
    username: text("username"),
    /** When the username was last changed. The first choice leaves it empty; after a change, the next waits 6 months. */
    usernameChangedAt: timestamp("username_changed_at", { withTimezone: true }),
    /** First-visit guides the member finished or skipped, so they never show again on any device. */
    guidesSeen: text("guides_seen").array().notNull().default(sql`'{}'::text[]`),
    /** Only the choices the member changed; the rest use the defaults in contracts. */
    notificationPreferences: jsonb("notification_preferences").notNull().default({}),
    email: text("email").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    /** Display only: never triggers a split. Days past the month's end clamp to its last day. */
    payday: integer("payday"),
    /** The salary source from setup. Expected salary is for previews only; splits use the confirmed pay-in. */
    employerName: text("employer_name"),
    expectedSalaryKobo: kobo("expected_salary_kobo"),
    /** ISO country code and E.164 phone number from the KYC profile step. */
    country: text("country"),
    phoneNumber: text("phone_number"),
    kycStatus: text("kyc_status", { enum: kycStatuses }).notNull().default("not_started"),
    kycUpdatedAt: timestamp("kyc_updated_at", { withTimezone: true }),
    /**
     * Set when the person deleted their sign-in but has money history, which is kept: their personal details are
     * erased and nothing can move. A member with no money history is deleted outright instead.
     */
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("members_account_id").on(t.accountId),
    uniqueIndex("members_username").on(t.username),
    check("members_account_id_shape", sql`${t.accountId} ~ '^[1-9][0-9]{8}$'`),
    check("members_username_shape", sql`${t.username} ~ '^[a-z][a-z0-9_]{2,19}$'`),
    check("members_payday_range", sql`${t.payday} between 1 and 31`),
    check("members_expected_salary_positive", sql`${t.expectedSalaryKobo} > 0`),
  ],
);

/**
 * One identity check: an ID number looked up with the provider, then a selfie compared with the ID photo.
 * The full ID number is stored only encrypted (the salary account needs it once approved). The hash finds the same
 * number across members without decrypting anything; the masked form is what people see.
 */
export const kycChecks = pgTable(
  "kyc_checks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    method: text("method", { enum: ["bvn", "nin"] }).notNull(),
    provider: text("provider", { enum: ["dojah"] }).notNull(),
    idNumberMasked: text("id_number_masked").notNull(),
    idNumberHash: text("id_number_hash").notNull(),
    idNumberEncrypted: text("id_number_encrypted").notNull(),
    /** null when the provider can't enforce names (sandbox). */
    nameMatched: boolean("name_matched"),
    /** Face check attempts (each one is a set of live frames). */
    selfieAttempts: integer("selfie_attempts").notNull().default(0),
    /** The weakest face match across the last attempt's frames, 0 to 100. */
    selfieConfidence: real("selfie_confidence"),
    /** The prompts the member must follow, in order, for the next face check. Cleared when used: one use only. */
    livenessChallenge: text("liveness_challenge"),
    livenessChallengeExpiresAt: timestamp("liveness_challenge_expires_at", { withTimezone: true }),
    status: text("status", { enum: kycStatuses }).notNull(),
    /** Shown to the member when they have to act, or why a person is reviewing. */
    reason: text("reason"),
    createdAt: createdAt(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    index("kyc_checks_member").on(t.memberId, t.createdAt),
    // One ID number can verify only one member.
    uniqueIndex("kyc_checks_one_approval_per_id").on(t.idNumberHash).where(sql`${t.status} = 'approved'`),
  ],
);

/** The member's dedicated salary account number at the payment provider. */
export const salaryAccounts = pgTable(
  "salary_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: text("member_id")
      .notNull()
      .unique()
      .references(() => members.id),
    provider: text("provider", { enum: ["flutterwave", "simulated"] }).notNull(),
    providerReference: text("provider_reference").notNull(),
    accountNumber: text("account_number").notNull(),
    bankName: text("bank_name").notNull(),
    accountName: text("account_name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("salary_accounts_provider_ref").on(t.provider, t.providerReference)],
);

/**
 * The member's virtual card. Only what is safe to keep: the full number stays with the card provider and is fetched
 * when the member asks to see it.
 */
export const paymentCards = pgTable("payment_cards", {
  id: uuid("id").primaryKey().defaultRandom(),
  memberId: text("member_id")
    .notNull()
    .unique()
    .references(() => members.id),
  /** "test" cards use published test numbers and can't pay for anything. */
  provider: text("provider", { enum: ["test"] }).notNull(),
  providerReference: text("provider_reference").notNull(),
  brand: text("brand", { enum: ["mastercard"] }).notNull(),
  cardholderName: text("cardholder_name").notNull(),
  last4: text("last4").notNull(),
  expiryMonth: integer("expiry_month").notNull(),
  expiryYear: integer("expiry_year").notNull(),
  createdAt: createdAt(),
});

export const wallets = pgTable(
  "wallets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    name: text("name").notNull(),
    category: text("category").notNull(),
    targetKobo: kobo("target_kobo"),
    accent: text("accent", { enum: ["green", "blue", "purple"] })
      .notNull()
      .default("green"),
    description: text("description"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("wallets_member").on(t.memberId), check("wallets_target_positive", sql`${t.targetKobo} > 0`)],
);

export const beneficiaries = pgTable(
  "beneficiaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    name: text("name").notNull(),
    category: text("category").notNull(),
    bankCode: text("bank_code").notNull(),
    bankName: text("bank_name").notNull(),
    accountNumber: text("account_number").notNull(),
    /** The name the bank returned for the account number, shown before the member saves. */
    resolvedAccountName: text("resolved_account_name").notNull(),
    narration: text("narration"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("beneficiaries_member").on(t.memberId),
    check("beneficiaries_account_number", sql`${t.accountNumber} ~ '^[0-9]{10}$'`),
  ],
);

/** One rule per destination. Exactly one of fixed_kobo or basis_points is set. */
export const splitRules = pgTable(
  "split_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    walletId: uuid("wallet_id").references(() => wallets.id),
    beneficiaryId: uuid("beneficiary_id").references(() => beneficiaries.id),
    name: text("name").notNull(),
    fixedKobo: kobo("fixed_kobo"),
    basisPoints: integer("basis_points"),
    priority: integer("priority").notNull(),
    status: text("status", { enum: ["draft", "active", "paused"] })
      .notNull()
      .default("draft"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("split_rules_member").on(t.memberId),
    uniqueIndex("split_rules_one_per_wallet").on(t.walletId),
    uniqueIndex("split_rules_one_per_beneficiary").on(t.beneficiaryId),
    check("split_rules_one_destination", sql`num_nonnulls(${t.walletId}, ${t.beneficiaryId}) = 1`),
    check("split_rules_one_amount", sql`num_nonnulls(${t.fixedKobo}, ${t.basisPoints}) = 1`),
    check("split_rules_fixed_positive", sql`${t.fixedKobo} > 0`),
    check("split_rules_bps_range", sql`${t.basisPoints} between 1 and 10000`),
    check("split_rules_priority_range", sql`${t.priority} between 1 and 10`),
  ],
);

/** Raw provider webhooks. The unique key is what makes a repeated webhook harmless. */
export const providerEvents = pgTable(
  "provider_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider", { enum: ["flutterwave", "simulated"] }).notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("provider_events_unique").on(t.provider, t.eventId)],
);

/** A confirmed salary credit into a member's salary account. */
export const salaryPayments = pgTable(
  "salary_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    provider: text("provider", { enum: ["flutterwave", "simulated"] }).notNull(),
    providerReference: text("provider_reference").notNull(),
    amountKobo: kobo("amount_kobo").notNull(),
    currency: text("currency", { enum: ["NGN"] })
      .notNull()
      .default("NGN"),
    senderName: text("sender_name"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("salary_payments_provider_ref").on(t.provider, t.providerReference),
    index("salary_payments_member").on(t.memberId),
    check("salary_payments_amount_positive", sql`${t.amountKobo} > 0`),
  ],
);

/** One split run: automatic for a salary payment, or a member's Run Now on unallocated funds. */
export const splitRuns = pgTable(
  "split_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    kind: text("kind", { enum: ["auto", "manual"] }).notNull(),
    salaryPaymentId: uuid("salary_payment_id").references(() => salaryPayments.id),
    /** The salary percentage rules were taken from, and what was available to split. */
    salaryKobo: kobo("salary_kobo").notNull(),
    availableKobo: kobo("available_kobo").notNull(),
    allocatedKobo: kobo("allocated_kobo").notNull(),
    status: text("status", { enum: ["pending", "successful", "partially_completed", "failed"] }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("split_runs_member").on(t.memberId),
    // A salary payment is split automatically at most once, whatever retries happen.
    uniqueIndex("split_runs_one_auto_per_payment").on(t.salaryPaymentId).where(sql`${t.kind} = 'auto'`),
    check("split_runs_auto_has_payment", sql`${t.kind} = 'manual' or ${t.salaryPaymentId} is not null`),
  ],
);

/** One line per rule in a run: a wallet allocation, a payout, or a skip with its reason. */
export const splitItems = pgTable(
  "split_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => splitRuns.id),
    ruleId: uuid("rule_id")
      .notNull()
      .references(() => splitRules.id),
    walletId: uuid("wallet_id").references(() => wallets.id),
    beneficiaryId: uuid("beneficiary_id").references(() => beneficiaries.id),
    amountKobo: kobo("amount_kobo").notNull(),
    status: text("status", {
      enum: ["allocated", "skipped", "queued", "in_flight", "succeeded", "failed", "reversed"],
    }).notNull(),
    skipReason: text("skip_reason", { enum: ["insufficient_funds", "zero_amount", "below_minimum"] }),
    /** Sent to the provider as the transfer reference; retries reuse it so nothing is paid twice. */
    transferReference: text("transfer_reference").unique(),
    provider: text("provider", { enum: ["flutterwave", "simulated"] }),
    providerTransferId: text("provider_transfer_id"),
    failureReason: text("failure_reason"),
    attempts: integer("attempts").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("split_items_one_per_rule").on(t.runId, t.ruleId),
    index("split_items_transfer_status").on(t.status).where(sql`${t.status} in ('queued', 'in_flight')`),
    check("split_items_one_destination", sql`num_nonnulls(${t.walletId}, ${t.beneficiaryId}) = 1`),
    check("split_items_skip_reason", sql`(${t.status} = 'skipped') = (${t.skipReason} is not null)`),
  ],
);

/** The activity log's sections, as in the admin screen. */
export const logCategories = ["auth", "activity", "staff", "navigation", "system"] as const;
export const logLevels = ["info", "warning", "error"] as const;

export const auditActions = [
  // Staff
  "kyc_approved",
  "kyc_rejected",
  "kyc_retry_asked",
  "kyc_review_needed",
  "test_salary_started",
  "reminder_sent",
  "announcement_sent",
  // Auth
  "sign_up",
  "sign_in",
  "sign_out",
  "security_change",
  // Activity
  "salary_received",
  "run_now",
  "transfer_sent",
  "wallet_move",
  "setup_change",
  // Navigation
  "page_visit",
  // System
  "server_error",
  "provider_down",
  "daily_check",
  "webhook_refused",
  "email_failed",
] as const;

/**
 * The activity log: what staff, members and the system did. Only the server writes it. Rows can never be changed.
 * Staff actions are kept for good; everything else can be deleted once it is 90 days old, and only then.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Staff are Clerk users and may have no member row, so this is not a foreign key. */
    actorId: text("actor_id").notNull(),
    /** Their name at the time. */
    actorName: text("actor_name").notNull(),
    category: text("category", { enum: logCategories }).notNull().default("staff"),
    level: text("level", { enum: logLevels }).notNull().default("info"),
    action: text("action", { enum: auditActions }).notNull(),
    /** Empty for system events. */
    memberId: text("member_id").references(() => members.id),
    detail: text("detail"),
    /** For sign-ins: the browser and device type, and the approximate city, from Clerk. Never an IP address. */
    device: text("device"),
    city: text("city"),
    /** The provider's id for the event that caused this entry, so a message sent twice is logged once. */
    eventId: text("event_id"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("audit_log_event").on(t.eventId),
    index("audit_log_created").on(t.createdAt, t.id),
    index("audit_log_member").on(t.memberId),
    index("audit_log_category").on(t.category, t.createdAt),
  ],
);
export type AuditRow = typeof auditLog.$inferSelect;

/** What the bell shows a member. Written with the change it describes. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    kind: text("kind", { enum: ["salary", "transfer", "failed", "account"] }).notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    /** The page it is about, opened when the member presses it. A path in the web app, set only by the server. */
    link: text("link").notNull().default("/dashboard"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_member").on(t.memberId, t.createdAt)],
);

/**
 * Emails waiting to be sent, or already sent. A money email is written in the same transaction as the money movement,
 * so it can never describe something that rolled back. `key` names the event, so the same event is emailed once.
 */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    key: text("key").notNull().unique(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    /** A path in the web app, such as /transactions, shown as a button. */
    link: text("link"),
    status: text("status", { enum: ["pending", "sending", "sent", "failed"] })
      .notNull()
      .default("pending"),
    tries: integer("tries").notNull().default(0),
    error: text("error"),
    createdAt: createdAt(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [index("email_outbox_member").on(t.memberId, t.status)],
);

/**
 * Ledger accounts, keyed like `salary:<memberId>`, `wallet:<walletId>`, `system:provider_clearing`.
 * net_debit_kobo is a cache kept by a trigger on postings; reconciliation checks it against the postings.
 */
export const ledgerAccounts = pgTable(
  "ledger_accounts",
  {
    key: text("key").primaryKey(),
    kind: text("kind", { enum: ["salary", "wallet", "payout_in_flight", "provider_clearing"] }).notNull(),
    memberId: text("member_id").references(() => members.id),
    currency: text("currency", { enum: ["NGN"] })
      .notNull()
      .default("NGN"),
    netDebitKobo: kobo("net_debit_kobo").notNull().default(sql`0`),
    createdAt: createdAt(),
  },
  (t) => [index("ledger_accounts_member").on(t.memberId)],
);

/** Immutable. The unique reference is how a retried write is recognised and refused. */
export const journalEntries = pgTable(
  "journal_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    kind: text("kind", {
      enum: [
        "salary_received",
        "allocate_to_wallet",
        "reserve_payout",
        "settle_payout",
        "reverse_payout",
        "wallet_to_salary",
        "member_transfer",
      ],
    }).notNull(),
    memberId: text("member_id").references(() => members.id),
    runId: uuid("run_id").references(() => splitRuns.id),
    createdAt: createdAt(),
  },
  (t) => [index("journal_entries_member").on(t.memberId, t.createdAt)],
);

/** Immutable. Positive is a debit, negative a credit; each entry's postings sum to zero (checked at commit). */
export const postings = pgTable(
  "postings",
  {
    id: bigserial("id", { mode: "bigint" }).primaryKey(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => journalEntries.id),
    accountKey: text("account_key")
      .notNull()
      .references(() => ledgerAccounts.key),
    amountKobo: kobo("amount_kobo").notNull(),
  },
  (t) => [
    index("postings_entry").on(t.entryId),
    index("postings_account").on(t.accountKey),
    check("postings_nonzero", sql`${t.amountKobo} <> 0`),
  ],
);

/** How often each person did each limited thing lately. One row per person and limit, reused when its time is up. */
export const requestCounts = pgTable("request_counts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
});

/** A member's authenticator app. It only counts once `confirmedAt` is set, when they typed a first code from it. */
export const twoFactor = pgTable("two_factor", {
  memberId: text("member_id")
    .primaryKey()
    .references(() => members.id),
  secretEncrypted: text("secret_encrypted").notNull(),
  /** The 30-second step of the last code used, so no code works twice. */
  lastStep: integer("last_step").notNull().default(0),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: createdAt(),
});
export type TwoFactorRow = typeof twoFactor.$inferSelect;

/**
 * A member's payment PIN, asked before money leaves their account. Only a keyed hash is kept. After 5 wrong PINs in a
 * row, `lockedUntil` stops all money moves for 30 minutes.
 */
export const paymentPins = pgTable(
  "payment_pins",
  {
    memberId: text("member_id")
      .primaryKey()
      .references(() => members.id),
    pinHash: text("pin_hash").notNull(),
    failedTries: integer("failed_tries").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("payment_pins_failed_tries_range", sql`${t.failedTries} between 0 and 4`)],
);

/** One row per unused backup code. Using a code deletes its row. */
export const twoFactorBackupCodes = pgTable(
  "two_factor_backup_codes",
  {
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    codeHash: text("code_hash").notNull(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.codeHash] })],
);

/** Clerk sessions that gave a code. A session that isn't here still has to, when its member has two-factor on. */
export const twoFactorSessions = pgTable(
  "two_factor_sessions",
  {
    sessionId: text("session_id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    passedAt: timestamp("passed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("two_factor_sessions_member").on(t.memberId)],
);

export type Member = typeof members.$inferSelect;
export type Wallet = typeof wallets.$inferSelect;
export type Beneficiary = typeof beneficiaries.$inferSelect;
export type SplitRuleRow = typeof splitRules.$inferSelect;
export type SalaryPayment = typeof salaryPayments.$inferSelect;
export type SplitRun = typeof splitRuns.$inferSelect;
export type SplitItem = typeof splitItems.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type KycCheck = typeof kycChecks.$inferSelect;
export type SalaryAccountRow = typeof salaryAccounts.$inferSelect;
export type PaymentCardRow = typeof paymentCards.$inferSelect;

/** The admin bell: things staff should look at, such as a verification waiting for review. Not the activity log. */
export const staffNotifications = pgTable(
  "staff_notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind", { enum: ["kyc_review", "kyc_approved", "payday_salary", "payout_failed"] }).notNull(),
    memberId: text("member_id").references(() => members.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("staff_notifications_created").on(t.createdAt)],
);

/** Which staff member has read which notification, so each has their own unread dot. */
export const staffNotificationReads = pgTable(
  "staff_notification_reads",
  {
    staffId: text("staff_id").notNull(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => staffNotifications.id, { onDelete: "cascade" }),
    readAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.staffId, t.notificationId] })],
);
