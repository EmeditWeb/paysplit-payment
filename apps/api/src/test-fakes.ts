// In-memory stand-ins for Clerk, Neon, Blob, Dojah and Flutterwave that record what the routes did. Tests only.
import { randomBytes } from "node:crypto";
import { notificationPreferencesFrom, type OnboardingStage } from "@paysplit/contracts";
import type {
  Beneficiary,
  FileRecord,
  KycCheck,
  Member,
  Notification,
  PaymentCardRow,
  SalaryAccountRow,
  SplitRuleRow,
  TwoFactorRow,
} from "@paysplit/db";
import type { IdentityRecord, LivenessReading, PayoutResult } from "@paysplit/domain";
import type { EmailInput } from "./email.js";
import { createSimulatedProvider } from "./providers/simulated.js";
import { createTestCards } from "./providers/test-card.js";
import { createIdSecrets } from "./secrets.js";
import {
  DestinationHasRule,
  IdAlreadyApproved,
  type NewAudit,
  NotEnoughMoney,
  type OpenPayout,
  RuleHasHistory,
  type Services,
  type StaffNotificationInput,
  type TransactionRow,
  type WalletWithBalance,
} from "./services.js";
import { usernameChangeableAt } from "./usernames.js";

export const testIds = { bvn: "22222222222", nin: "70123456789" } as const;

export const liveReading = (o: Partial<LivenessReading> = {}): LivenessReading => ({
  faceDetected: true,
  multipleFaces: false,
  live: true,
  liveProbability: 98,
  smiling: false,
  mouthOpen: false,
  ...o,
});

export function fakeServices(opts: { enforcesNames?: boolean } = {}) {
  const rows = new Map<string, FileRecord>();
  const blobs = new Map<string, Buffer>();
  const avatarUrls = new Map<string, string | null>();
  const onboarding = new Map<string, OnboardingStage>();
  const members = new Map<string, Member>();
  const checks: KycCheck[] = [];
  const accounts = new Map<string, SalaryAccountRow>();
  const wallets: WalletWithBalance[] = [];
  const beneficiaries: Beneficiary[] = [];
  const rules: SplitRuleRow[] = [];
  /** Rules a split has used, so they can't be deleted. */
  const usedRules = new Set<string>();
  const cards = new Map<string, PaymentCardRow>();
  const audit: NewAudit[] = [];
  /** Emails queued, and what the fake mailer "sent". Set `emails.failing` to make sending fail. */
  const emails = {
    queued: [] as (EmailInput & { id: string; memberId: string; status: string; tries: number })[],
    sent: [] as { to: string; subject: string; text: string; html: string }[],
    failing: false,
    /** While set, sending waits for it: a mail server that hasn't answered yet. */
    stalled: null as Promise<void> | null,
  };
  const twoFactor = new Map<string, TwoFactorRow>();
  const staffNotes: (StaffNotificationInput & { id: string; createdAt: string; readBy: Set<string> })[] = [];
  const pins = new Map<string, { pinHash: string; failedTries: number; lockedUntil: Date | null }>();
  const backupCodes = new Map<string, Set<string>>();
  const passedSessions = new Set<string>();
  const counts = new Map<string, number>();
  const stamps = () => ({ id: crypto.randomUUID(), createdAt: new Date(), updatedAt: new Date() });
  const mine = <T extends { memberId: string }>(list: T[], memberId: string) =>
    list.filter((x) => x.memberId === memberId);
  const patch = <T extends { id: string; memberId: string }>(
    list: T[],
    memberId: string,
    id: string,
    change: object,
  ) => {
    const row = list.find((x) => x.id === id && x.memberId === memberId);
    if (row) Object.assign(row, change);
    return !!row;
  };
  const calls = { lookup: 0, faceRead: 0, liveness: 0, match: 0, createAccount: 0, getMember: 0 };
  // The face reader takes the next queued reading; the live check for the same frame reports its live part.
  let current = liveReading();
  /** What Dojah says about each frame, in the order the frames are checked. Defaults to a live neutral face. */
  const readings: LivenessReading[] = [];
  const control = {
    record: {
      firstName: "Ada",
      lastName: "Okafor",
      middleName: null,
      dateOfBirth: null,
      phoneNumber: null,
    } as IdentityRecord,
    matchConfidence: 99,
    role: "customer",
    passwordMinutesAgo: 1 as number | null,
    accountProviderDown: false,
  };
  const simulated = createSimulatedProvider();
  /** Records what the money service asked for. The real store's rules are tested against Postgres. */
  const money = {
    salaries: [] as { memberId: string; providerReference: string; amountKobo: bigint }[],
    monthTotals: [] as {
      memberId: string;
      receivedKobo: bigint;
      walletsKobo: bigint;
      banksKobo: bigint;
      failed: number;
    }[],
    paydayMembers: [] as { id: string; email: string; payday: number; expectedSalaryKobo: bigint }[],
    transfers: [] as { reference: string; fromId: string; toId: string; amountKobo: bigint }[],
    payouts: [] as OpenPayout[],
    settled: [] as { reference: string; result: Pick<PayoutResult, "status"> }[],
    events: new Map<string, boolean>(),
    notifications: [] as Notification[],
    published: [] as string[],
    broken: [] as string[],
    walletKobo: 0n,
    rows: [] as TransactionRow[],
    periods: [] as { since: Date; before: Date }[],
  };
  /** Work that goes on after the answer. */
  const background: Promise<unknown>[] = [];
  const users: Record<string, { firstName: string; lastName: string }> = {
    user_1: { firstName: "Ada", lastName: "Okafor" },
    user_2: { firstName: "Bola", lastName: "Ade" },
  };

  const setMemberStatus = (memberId: string, status: Member["kycStatus"]) => {
    const m = members.get(memberId);
    if (m) members.set(memberId, { ...m, kycStatus: status, kycUpdatedAt: new Date() });
  };

  const services: Services = {
    // "good" and "other" are two members; anything after a dash is another sign-in by the same one.
    verifySession: async (token) => {
      const userId = { good: "user_1", other: "user_2" }[token.split("-")[0] as string];
      return userId ? { id: `sess_${token}`, userId, passwordMinutesAgo: control.passwordMinutesAgo } : null;
    },
    getMember: async (id) => {
      calls.getMember++;
      return {
        id,
        ...(users[id] ?? { firstName: "Ada", lastName: "Okafor" }),
        email: `${id}@example.com`,
        publicMetadata: { role: control.role, onboarding: onboarding.get(id) ?? "kyc" },
      };
    },
    countRequest: async (key, seconds) => {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return { count, secondsLeft: seconds };
    },
    background: (work) => void background.push(work),
    accounts: {
      exists: async (id) => members.has(id),
      ensure: async ({ id, email, firstName, lastName }) => {
        if (!members.has(id)) money.published.push(id);
        const row: Member = members.get(id) ?? {
          id,
          accountId: String(100_000_001 + members.size),
          username: null,
          closedAt: null,
          notificationPreferences: {},
          email,
          firstName,
          lastName,
          payday: null,
          employerName: null,
          expectedSalaryKobo: null,
          country: null,
          phoneNumber: null,
          kycStatus: "not_started",
          kycUpdatedAt: null,
          usernameChangedAt: null,
          guidesSeen: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        members.set(id, row);
        return row;
      },
      setUsername: async (memberId, username) => {
        const row = members.get(memberId);
        if (!row || row.username === username) return "saved";
        if ([...members.values()].some((m) => m.username === username && m.id !== memberId)) return "taken";
        const lockedUntil = usernameChangeableAt(row.usernameChangedAt);
        if (lockedUntil && lockedUntil > new Date()) return { lockedUntil };
        members.set(memberId, { ...row, username, usernameChangedAt: row.username ? new Date() : null });
        return "saved";
      },
      markGuide: async (memberId, guide) => {
        const row = members.get(memberId);
        if (!row) return;
        const seen =
          guide === null ? [] : row.guidesSeen.includes(guide) ? row.guidesSeen : [...row.guidesSeen, guide];
        members.set(memberId, { ...row, guidesSeen: seen });
      },
      setNotificationPreferences: async (memberId, patch) => {
        const row = members.get(memberId);
        const saved = { ...(row?.notificationPreferences as object), ...patch };
        if (row) members.set(memberId, { ...row, notificationPreferences: saved });
        return saved;
      },
      takenUsernames: async (usernames) =>
        [...members.values()].flatMap((m) =>
          m.username && usernames.includes(m.username) ? m.username : [],
        ),
      erase: async (memberId) => {
        const row = members.get(memberId);
        if (!row) return "unknown";
        if (money.salaries.some((x) => x.memberId === memberId)) {
          members.set(memberId, { ...row, closedAt: new Date(), firstName: "Closed", lastName: "account" });
          return "closed";
        }
        members.delete(memberId);
        return "deleted";
      },
    },
    staffNotifications: {
      add: async (n) => {
        staffNotes.unshift({
          ...n,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          readBy: new Set(),
        });
      },
      list: async (staffId) => ({
        data: staffNotes.slice(0, 30).map(({ readBy, ...n }) => ({ ...n, read: readBy.has(staffId) })),
        unread: staffNotes.filter((n) => !n.readBy.has(staffId)).length,
      }),
      read: async (staffId, id) => {
        staffNotes.find((n) => n.id === id)?.readBy.add(staffId);
      },
      readAll: async (staffId) => {
        for (const n of staffNotes) n.readBy.add(staffId);
      },
    },
    paymentPins: {
      state: async (memberId) => ({
        set: pins.has(memberId),
        lockedUntil: pins.get(memberId)?.lockedUntil ?? null,
      }),
      save: async (memberId, pinHash) => {
        pins.set(memberId, { pinHash, failedTries: 0, lockedUntil: null });
      },
      check: async (memberId, pinHash) => {
        const row = pins.get(memberId);
        if (!row) return "not_set";
        if (row.lockedUntil && row.lockedUntil > new Date()) return { lockedUntil: row.lockedUntil };
        if (row.pinHash === pinHash) {
          pins.set(memberId, { ...row, failedTries: 0, lockedUntil: null });
          return "ok";
        }
        if (row.failedTries >= 4) {
          const lockedUntil = new Date(Date.now() + 30 * 60_000);
          pins.set(memberId, { ...row, failedTries: 0, lockedUntil });
          return { lockedUntil };
        }
        pins.set(memberId, { ...row, failedTries: row.failedTries + 1, lockedUntil: null });
        return { triesLeft: 5 - (row.failedTries + 1) };
      },
    },
    twoFactor: {
      state: async (memberId, sessionId) => {
        const enabled = !!twoFactor.get(memberId)?.confirmedAt;
        return { enabled, passed: !enabled || passedSessions.has(sessionId) };
      },
      find: async (memberId) => twoFactor.get(memberId) ?? null,
      begin: async (memberId, secretEncrypted) => {
        if (twoFactor.get(memberId)?.confirmedAt) return false;
        twoFactor.set(memberId, {
          memberId,
          secretEncrypted,
          lastStep: 0,
          confirmedAt: null,
          createdAt: new Date(),
        });
        return true;
      },
      turnOn: async (memberId, { step, codeHashes, sessionId }) => {
        const row = twoFactor.get(memberId);
        if (!row) return false;
        Object.assign(row, { confirmedAt: new Date(), lastStep: step });
        backupCodes.set(memberId, new Set(codeHashes));
        passedSessions.add(sessionId);
        return true;
      },
      useStep: async (memberId, step) => {
        const row = twoFactor.get(memberId);
        if (!row || row.lastStep >= step) return false;
        row.lastStep = step;
        return true;
      },
      useBackupCode: async (memberId, codeHash) => backupCodes.get(memberId)?.delete(codeHash) ?? false,
      pass: async (_, sessionId) => {
        passedSessions.add(sessionId);
      },
      replaceBackupCodes: async (memberId, hashes) => {
        backupCodes.set(memberId, new Set(hashes));
      },
      turnOff: async (memberId) => {
        twoFactor.delete(memberId);
        backupCodes.delete(memberId);
        passedSessions.clear();
      },
    },
    /** Paging and search are tested against Postgres. */
    admin: {
      summary: async () => ({ total: members.size, verified: 0, inReview: 0, receivedKobo: 0n }),
      members: async ({ id }) => ({
        rows: [...members.values()]
          .filter((m) => !id || m.id === id)
          .map((m) => ({
            ...m,
            avatarUrl: null,
            receivedKobo: 0n,
            bankName: accounts.get(m.id)?.bankName ?? null,
            lastFour: accounts.get(m.id)?.accountNumber.slice(-4) ?? null,
          })),
        next: null,
      }),
      salaries: async () => ({ rows: [], next: null }),
      auditLog: async () => ({ rows: [], next: null }),
      signedInFromBefore: async (memberId, place, eventId) =>
        audit.some(
          (a) =>
            a.memberId === memberId &&
            a.action === "sign_in" &&
            a.eventId !== eventId &&
            a.device === place.device &&
            a.city === place.city,
        ),
      logCounts: async () => {
        const counts = { auth: 0, activity: 0, staff: 0, navigation: 0, system: 0 };
        for (const e of audit) counts[e.category ?? "staff"]++;
        return counts;
      },
      purgeOldLogs: async () => 0,
      recordAudit: async (entry) => {
        if (entry.eventId && audit.some((a) => a.eventId === entry.eventId)) return;
        audit.push(entry);
      },
      announce: async (message, entry) => {
        if (audit.some((a) => a.eventId === entry.eventId)) return null;
        audit.push(entry);
        const open = [...members.values()].filter((m) => !m.closedAt);
        for (const m of open)
          money.notifications.push({
            ...message,
            kind: "account",
            id: crypto.randomUUID(),
            memberId: m.id,
            readAt: null,
            createdAt: new Date(),
          });
        return open.length;
      },
    },
    signInPlace: async () => ({ device: "Chrome on desktop", city: "Lagos, NG" }),
    setAvatarUrl: async (id, url) => {
      avatarUrls.set(id, url);
    },
    setOnboarding: async (id, stage) => {
      onboarding.set(id, stage);
    },
    avatars: {
      find: async (ownerId) => rows.get(ownerId) ?? null,
      save: async (avatar) => {
        const row = { ...avatar, id: crypto.randomUUID(), purpose: "avatar" as const, createdAt: new Date() };
        rows.set(avatar.ownerId, row);
        return row;
      },
      remove: async (ownerId) => {
        rows.delete(ownerId);
      },
    },
    storage: {
      put: async (pathname, data) => {
        const url = `https://blob.test/${pathname}`;
        blobs.set(url, data);
        return { url };
      },
      remove: async (url) => {
        blobs.delete(url);
      },
    },
    verification: {
      name: "dojah",
      enforcesNames: opts.enforcesNames ?? true,
      lookup: async ({ number }) => {
        calls.lookup++;
        return number === testIds.bvn || number === testIds.nin ? control.record : null;
      },
      checkLiveness: async () => {
        calls.liveness++;
        return { live: current.live, liveProbability: current.liveProbability };
      },
      matchFace: async () => {
        calls.match++;
        return { match: control.matchConfidence >= 50, confidence: control.matchConfidence };
      },
    },
    faceReader: {
      name: "facepp",
      read: async () => {
        calls.faceRead++;
        current = readings.shift() ?? liveReading();
        const faceCount = !current.faceDetected ? 0 : current.multipleFaces ? 2 : 1;
        return { faceCount, smiling: current.smiling, mouthOpen: current.mouthOpen };
      },
    },
    salaryAccounts: {
      name: "simulated",
      createSalaryAccount: async (input) => {
        calls.createAccount++;
        if (control.accountProviderDown) throw new Error("provider down");
        return simulated.createSalaryAccount(input);
      },
    },
    banks: simulated,
    payments: simulated,
    realtime: {
      publish: async (memberId) => {
        money.published.push(memberId);
      },
      publishStaff: async () => {},
      publishEveryone: async () => {},
      access: async (id, to) => ({ url: `https://realtime.test/${to === "staff" ? "staff" : id}` }),
    },
    email: {
      queue: async (memberId, email) => {
        if (emails.queued.some((e) => e.key === email.key)) return;
        const prefs = notificationPreferencesFrom(members.get(memberId)?.notificationPreferences);
        if (email.follows !== "always" && !prefs[email.follows]) return;
        emails.queued.push({ ...email, id: crypto.randomUUID(), memberId, status: "pending", tries: 0 });
      },
      claim: async (memberId, limit) =>
        emails.queued
          .filter((e) => e.status === "pending" && (!memberId || e.memberId === memberId))
          .slice(0, limit)
          .map((e) => {
            e.status = "sending";
            e.tries++;
            return {
              id: e.id,
              memberId: e.memberId,
              to: `${e.memberId}@example.com`,
              firstName: members.get(e.memberId)?.firstName ?? "",
              subject: e.subject,
              body: e.body,
              link: e.link ?? null,
            };
          }),
      sent: async (id) => {
        const e = emails.queued.find((x) => x.id === id);
        if (e) e.status = "sent";
      },
      failed: async (id) => {
        const e = emails.queued.find((x) => x.id === id);
        if (!e) return false;
        e.status = e.tries >= 3 ? "failed" : "pending";
        return e.status === "failed";
      },
      abandonStuck: async () => 0,
    },
    mailer: {
      webUrl: "http://localhost:3000",
      send: async (message) => {
        if (emails.stalled) await emails.stalled;
        if (emails.failing) throw new Error("SMTP refused");
        emails.sent.push(message);
      },
    },
    money: {
      receiveSalary: async (p) => {
        if (!members.has(p.memberId)) return "unknown_member";
        if (money.salaries.some((x) => x.providerReference === p.providerReference))
          return "already_received";
        money.salaries.push(p);
        return "received";
      },
      runNow: async (memberId) => money.salaries.some((p) => p.memberId === memberId),
      salariesSince: async (memberId) => money.salaries.filter((p) => p.memberId === memberId).length,
      paydayMembers: async () => money.paydayMembers,
      brokenAccounts: async () => money.broken,
      monthTotals: async () => money.monthTotals,
      openPayouts: async ({ memberId }) =>
        money.payouts.filter((p) => !memberId || p.memberId === memberId).map((p) => ({ ...p })),
      claimPayout: async (reference) => {
        const p = money.payouts.find((x) => x.reference === reference && x.status === "queued");
        if (p) p.status = "in_flight";
        return !!p;
      },
      settlePayout: async (reference, result) => {
        const at = money.payouts.findIndex((p) => p.reference === reference && p.status === "in_flight");
        const [p] = at < 0 ? [] : money.payouts.splice(at, 1);
        if (!p) return null;
        money.settled.push({ reference, result });
        return { memberId: p.memberId };
      },
      findRecipient: async (to) => {
        const wanted = to.trim().replace(/^@/, "").toLowerCase();
        const m = [...members.values()].find(
          (x) => (x.username === wanted || x.accountId === wanted) && x.kycStatus === "approved",
        );
        return m
          ? {
              id: m.id,
              firstName: m.firstName,
              lastName: m.lastName,
              username: m.username,
              accountId: m.accountId,
            }
          : null;
      },
      sendToMember: async (fromId, { toId, amountKobo, key }) => {
        const reference = `send:${fromId}:${key}`;
        if (money.transfers.some((t) => t.reference === reference)) return "repeat";
        const sum = (xs: bigint[]) => xs.reduce((a, b) => a + b, 0n);
        const balance =
          sum(money.salaries.filter((p) => p.memberId === fromId).map((p) => p.amountKobo)) +
          sum(money.transfers.filter((t) => t.toId === fromId).map((t) => t.amountKobo)) -
          sum(money.transfers.filter((t) => t.fromId === fromId).map((t) => t.amountKobo));
        if (amountKobo > balance) throw new NotEnoughMoney();
        money.transfers.push({ reference, fromId, toId, amountKobo });
        return "sent";
      },
      moveToSalary: async (memberId, { walletId, amountKobo }) => {
        if (!mine(wallets, memberId).some((w) => w.id === walletId)) return false;
        if (amountKobo > money.walletKobo) throw new NotEnoughMoney();
        return true;
      },
      summary: async (memberId) => {
        const salary = money.salaries.findLast((p) => p.memberId === memberId);
        return {
          balanceKobo: salary?.amountKobo ?? 0n,
          receivedKobo: salary?.amountKobo ?? 0n,
          distributedKobo: 0n,
          latest: salary ? { salaryKobo: salary.amountKobo, receivedAt: new Date(), parts: [] } : null,
          cashFlow: [],
          runNow: [],
          tooSmall: [],
        };
      },
      transactions: async (_, q) => ({ rows: money.rows.filter((r) => !q.id || r.id === q.id), next: null }),
      statement: async (_, period) => {
        money.periods.push(period);
        return { openingKobo: 0n, rows: money.rows };
      },
      notify: async (memberId, n) => {
        money.notifications.push({
          ...n,
          id: crypto.randomUUID(),
          memberId,
          readAt: null,
          createdAt: new Date(),
        });
      },
      notifications: async (memberId) => mine(money.notifications, memberId),
      markRead: async (memberId, id) => {
        patch(money.notifications, memberId, id, { readAt: new Date() });
      },
      markReadUpTo: async (memberId, id) => {
        const own = mine(money.notifications, memberId);
        const newest = own.findIndex((n) => n.id === id);
        for (const n of own.slice(0, newest + 1)) n.readAt ??= new Date();
      },
      recordEvent: async ({ provider, eventId }) => {
        const key = `${provider}:${eventId}`;
        if (money.events.get(key)) return "done";
        money.events.set(key, false);
        return "new";
      },
      finishEvent: async ({ provider, eventId }) => {
        money.events.set(`${provider}:${eventId}`, true);
      },
    },
    testAccount: { bankCode: "044", accountNumber: "0690000031" },
    cards: createTestCards(),
    split: {
      progress: async (memberId) => {
        const member = members.get(memberId);
        if (!member) return null;
        return {
          member,
          hasWallet: mine(wallets, memberId).length > 0,
          hasBeneficiary: mine(beneficiaries, memberId).length > 0,
          hasRule: mine(rules, memberId).length > 0,
        };
      },
      saveSalarySource: async (memberId, source) => {
        const m = members.get(memberId);
        if (m) members.set(memberId, { ...m, ...source });
      },
      wallets: async (memberId) => mine(wallets, memberId),
      createWallet: async (memberId, input) => {
        const row = {
          ...stamps(),
          memberId,
          ...input,
          description: null,
          archivedAt: null,
          balanceKobo: 0n,
          receivedKobo: 0n,
          movedBackKobo: 0n,
        };
        wallets.push(row);
        return row;
      },
      updateWallet: async (memberId, id, input) => patch(wallets, memberId, id, input),
      beneficiaries: async (memberId) => mine(beneficiaries, memberId),
      createBeneficiary: async (memberId, input) => {
        const row = { ...stamps(), memberId, ...input, archivedAt: null };
        beneficiaries.push(row);
        return row;
      },
      updateBeneficiary: async (memberId, id, input) => patch(beneficiaries, memberId, id, input),
      rules: async (memberId) =>
        mine(rules, memberId)
          .sort((a, b) => a.priority - b.priority)
          .map((r) => ({
            ...r,
            status:
              r.status === "active" && members.get(memberId)?.kycStatus !== "approved" ? "draft" : r.status,
            allocatedThisMonthKobo: 0n,
            destinationName:
              [...wallets, ...beneficiaries].find((d) => d.id === (r.walletId ?? r.beneficiaryId))?.name ??
              "",
          })),
      createRule: async (memberId, input) => {
        if (
          rules.some(
            (r) =>
              (input.walletId && r.walletId === input.walletId) ||
              (input.beneficiaryId && r.beneficiaryId === input.beneficiaryId),
          )
        )
          throw new DestinationHasRule();
        const row = { ...stamps(), memberId, ...input };
        rules.push(row);
        return row.id;
      },
      updateRule: async (memberId, id, change) => patch(rules, memberId, id, change),
      deleteRule: async (memberId, id) => {
        const at = rules.findIndex((r) => r.id === id && r.memberId === memberId);
        if (at < 0) return false;
        if (usedRules.has(id)) throw new RuleHasHistory();
        rules.splice(at, 1);
        return true;
      },
      card: async (memberId) => cards.get(memberId) ?? null,
      saveCard: async (memberId, provider, cardholderName, card) => {
        const row = cards.get(memberId) ?? {
          id: crypto.randomUUID(),
          memberId,
          provider,
          cardholderName,
          createdAt: new Date(),
          ...card,
        };
        cards.set(memberId, row);
        return row;
      },
    },
    idSecrets: createIdSecrets(randomBytes(32).toString("base64")),
    kyc: {
      state: async (memberId) => {
        const member = members.get(memberId) ?? null;
        const check = [...checks].reverse().find((c) => c.memberId === memberId) ?? null;
        return { member, check, account: accounts.get(memberId) ?? null };
      },
      saveProfile: async (m, profile) => {
        members.set(m.id, { ...(await services.accounts.ensure(m)), ...profile, updatedAt: new Date() });
      },
      checksSince: async (memberId, since) =>
        checks.filter((c) => c.memberId === memberId && c.createdAt >= since).length,
      approvedForAnother: async (hash, memberId) =>
        checks.some((c) => c.idNumberHash === hash && c.status === "approved" && c.memberId !== memberId),
      startCheck: async (check) => {
        const row: KycCheck = {
          ...check,
          id: crypto.randomUUID(),
          provider: "dojah",
          selfieAttempts: 0,
          selfieConfidence: null,
          livenessChallenge: null,
          livenessChallengeExpiresAt: null,
          createdAt: new Date(),
          decidedAt: null,
        };
        checks.push(row);
        setMemberStatus(check.memberId, check.status);
        return row;
      },
      setChallenge: async (checkId, prompts, expiresAt) => {
        const c = checks.find((x) => x.id === checkId);
        if (c)
          Object.assign(c, { livenessChallenge: prompts.join(","), livenessChallengeExpiresAt: expiresAt });
      },
      takeChallenge: async (checkId) => {
        const c = checks.find((x) => x.id === checkId);
        if (!c?.livenessChallenge || !c.livenessChallengeExpiresAt) return null;
        const taken = {
          prompts: c.livenessChallenge.split(",") as never,
          expiresAt: c.livenessChallengeExpiresAt,
        };
        Object.assign(c, { livenessChallenge: null, livenessChallengeExpiresAt: null });
        return taken;
      },
      recordLiveness: async (checkId, memberId, r) => {
        const c = checks.find((x) => x.id === checkId);
        if (!c) return;
        if (
          r.status === "approved" &&
          checks.some((x) => x.idNumberHash === c.idNumberHash && x.status === "approved" && x.id !== c.id)
        )
          throw new IdAlreadyApproved();
        Object.assign(c, {
          selfieAttempts: r.attempt,
          selfieConfidence: r.lowestMatch,
          status: r.status,
          reason: r.reason,
        });
        setMemberStatus(memberId, r.status);
      },
      recordReview: async (checkId, memberId, r, entry) => {
        const c = checks.find((x) => x.id === checkId);
        if (!c || members.get(memberId)?.kycStatus !== "pending_review") return false;
        Object.assign(c, r);
        setMemberStatus(memberId, r.status);
        audit.push(entry);
        return true;
      },
      provisionAccount: async (memberId, provider, create) => {
        const existing = accounts.get(memberId);
        if (existing) return existing;
        const a = await create();
        const row: SalaryAccountRow = {
          ...a,
          id: crypto.randomUUID(),
          memberId,
          provider,
          createdAt: new Date(),
        };
        accounts.set(memberId, row);
        return row;
      },
    },
  };
  return {
    services,
    rows,
    blobs,
    avatarUrls,
    onboarding,
    members,
    checks,
    accounts,
    audit,
    emails,
    counts,
    cards,
    money,
    usedRules,
    calls,
    pins,
    staffNotes,
    /** Sets a member's payment PIN the way the API would store it. */
    setPin: (memberId: string, pin: string) =>
      services.paymentPins.save(memberId, services.idSecrets.hash("payment-pin", `${memberId}:${pin}`)),
    /** Waits for work that went on after the answer. */
    settle: () => Promise.all(background.splice(0)),
    readings,
    control,
  };
}
