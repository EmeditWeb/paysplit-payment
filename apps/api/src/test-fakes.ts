// In-memory stand-ins for Clerk, Neon, Blob, Dojah and Flutterwave that record what the routes did. Tests only.
import { randomBytes } from "node:crypto";
import type { OnboardingStage } from "@paysplit/contracts";
import type { FileRecord, KycCheck, Member, SalaryAccountRow } from "@paysplit/db";
import type { IdentityRecord, LivenessReading } from "@paysplit/domain";
import { createSimulatedProvider } from "./providers/simulated.js";
import { createIdSecrets } from "./secrets.js";
import { IdAlreadyApproved, type Services } from "./services.js";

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
  const calls = { lookup: 0, liveness: 0, match: 0, createAccount: 0 };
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
    accountProviderDown: false,
  };
  const simulated = createSimulatedProvider();
  const users: Record<string, { firstName: string; lastName: string }> = {
    user_1: { firstName: "Ada", lastName: "Okafor" },
    user_2: { firstName: "Bola", lastName: "Ade" },
  };

  const setMemberStatus = (memberId: string, status: Member["kycStatus"]) => {
    const m = members.get(memberId);
    if (m) members.set(memberId, { ...m, kycStatus: status, kycUpdatedAt: new Date() });
  };

  const services: Services = {
    verifySession: async (token) => (token === "good" ? "user_1" : token === "other" ? "user_2" : null),
    getMember: async (id) => ({
      id,
      ...(users[id] ?? { firstName: "Ada", lastName: "Okafor" }),
      email: `${id}@example.com`,
      publicMetadata: { role: "customer", onboarding: onboarding.get(id) ?? "kyc" },
    }),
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
        return readings.shift() ?? liveReading();
      },
      matchFace: async () => {
        calls.match++;
        return { match: control.matchConfidence >= 50, confidence: control.matchConfidence };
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
    idSecrets: createIdSecrets(randomBytes(32).toString("base64")),
    kyc: {
      state: async (memberId) => {
        const member = members.get(memberId) ?? null;
        const check = [...checks].reverse().find((c) => c.memberId === memberId) ?? null;
        return { member, check, account: accounts.get(memberId) ?? null };
      },
      saveProfile: async (m, profile) => {
        const existing = members.get(m.id);
        members.set(m.id, {
          id: m.id,
          email: m.email,
          firstName: m.firstName,
          lastName: m.lastName,
          payday: existing?.payday ?? null,
          kycStatus: existing?.kycStatus ?? "not_started",
          kycUpdatedAt: existing?.kycUpdatedAt ?? null,
          createdAt: existing?.createdAt ?? new Date(),
          updatedAt: new Date(),
          ...profile,
        });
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
    calls,
    readings,
    control,
  };
}
