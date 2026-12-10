import { AppError, type KycState } from "@paysplit/contracts";
import type { KycCheck } from "@paysplit/db";
import {
  canSubmitIdentity,
  combineReading,
  decideLiveness,
  type FrameResult,
  type KycMethod,
  type KycStatus,
  livenessRules,
  localNigerianPhone,
  maskIdNumber,
  maskPhone,
  moveKyc,
  namesMatch,
  newChallenge,
  normalizeNigerianPhone,
  promptText,
} from "@paysplit/domain";
import { type ClerkMember, IdAlreadyApproved, type Services } from "./services.js";
import { createSplit } from "./split.js";

/** Lookups cost money and can be used to fish for valid numbers, so each member gets a few a day. */
export const identityAttemptsPerDay = 5;

const conflict = (message: string) => new AppError("CONFLICT", { message });
const idLabel = (m: KycMethod) => m.toUpperCase();

/** A check whose ID number was found and accepted, so the face check can follow. */
const readyForSelfie = (c: KycCheck | null): c is KycCheck =>
  !!c && (c.status === "in_progress" || (c.status === "action_required" && c.selfieAttempts > 0));

/**
 * The KYC journey: profile (country, phone) → ID number lookup → live face check → approved, then a salary account.
 * Every step is checked against the member's current status on the server, so skipping ahead from the browser or
 * calling the API directly gets nowhere.
 */
export function createKyc(
  s: Services,
  opts: { now?: () => Date; onAccountError?: (err: unknown) => void } = {},
) {
  const now = opts.now ?? (() => new Date());

  async function state(member: ClerkMember): Promise<KycState> {
    const { member: row, check, account } = await s.kyc.state(member.id);
    // Every page asks for this first, so a new sign-up gets their record and account ID on their first visit.
    if (!row) await s.accounts.ensure(member);
    const status: KycStatus = row?.kycStatus ?? "not_started";
    const nextStep: KycState["nextStep"] = !row?.phoneNumber
      ? "profile"
      : status === "approved"
        ? "approved"
        : status === "rejected"
          ? "rejected"
          : status === "pending_review"
            ? "review"
            : readyForSelfie(check)
              ? "selfie"
              : "identity";
    return {
      status,
      nextStep,
      method: check?.method ?? null,
      maskedIdNumber: check?.idNumberMasked ?? null,
      reason: check?.reason ?? null,
      country: row?.country ?? null,
      maskedPhone: row?.phoneNumber ? maskPhone(row.phoneNumber) : null,
      salaryAccount: account
        ? {
            accountNumber: account.accountNumber,
            bankName: account.bankName,
            accountName: account.accountName,
            provider: account.provider,
          }
        : null,
      sandbox: !s.verification.enforcesNames,
    };
  }

  async function saveProfile(member: ClerkMember, input: { country: string; phoneNumber: string }) {
    const { member: row } = await s.kyc.state(member.id);
    if (row?.kycStatus === "approved") throw conflict("Your identity is already verified.");
    if (input.country !== "NG")
      throw conflict("Verification is available for Nigeria only for now. International support is coming.");
    const phoneNumber = normalizeNigerianPhone(input.phoneNumber);
    if (!phoneNumber)
      throw new AppError("VALIDATION_FAILED", {
        details: [{ field: "phoneNumber", message: "Enter a Nigerian mobile number, like 0803 123 4567." }],
      });
    await s.kyc.saveProfile(member, { country: "NG", phoneNumber });
    return state(member);
  }

  async function submitIdentity(member: ClerkMember, input: { method: KycMethod; number: string }) {
    const { member: row } = await s.kyc.state(member.id);
    if (!row?.phoneNumber) throw conflict("Add your phone number first.");
    if (!canSubmitIdentity(row.kycStatus))
      throw conflict(
        row.kycStatus === "approved"
          ? "Your identity is already verified."
          : "Your verification is being reviewed. We'll let you know when it's done.",
      );
    const since = new Date(now().getTime() - 24 * 60 * 60 * 1000);
    if ((await s.kyc.checksSince(member.id, since)) >= identityAttemptsPerDay)
      throw new AppError("RATE_LIMITED", { message: "Too many attempts today. Please try again tomorrow." });

    const idNumberHash = s.idSecrets.hash(input.method, input.number);
    const base = {
      memberId: member.id,
      method: input.method,
      idNumberMasked: maskIdNumber(input.number),
      idNumberHash,
      idNumberEncrypted: s.idSecrets.encrypt(input.number),
    };
    const finish = async (status: KycStatus, nameMatched: boolean | null, reason: string | null) => {
      moveKyc(row.kycStatus, status);
      await s.kyc.startCheck({ ...base, status, nameMatched, reason });
      return state(member);
    };

    if (await s.kyc.approvedForAnother(idNumberHash, member.id))
      return finish(
        "action_required",
        null,
        `This ${idLabel(input.method)} is already verified on another PaySplit account. Contact support if it's yours.`,
      );
    const record = await s.verification.lookup(input);
    if (!record)
      return finish(
        "action_required",
        null,
        `We couldn't find that ${idLabel(input.method)}. Check the number and try again.`,
      );
    if (!s.verification.enforcesNames) return finish("in_progress", null, null);
    if (!namesMatch(member, record))
      return finish(
        "action_required",
        false,
        `The name on your ${idLabel(input.method)} doesn't match your profile name. Update your profile to match your ID, then try again.`,
      );
    return finish("in_progress", true, null);
  }

  /** Starts a face check: the prompts to follow, in a random order, valid for a short time and only once. */
  async function startLiveness(member: ClerkMember) {
    const { check } = await s.kyc.state(member.id);
    if (!readyForSelfie(check)) throw conflict("Verify your BVN or NIN first.");
    const prompts = newChallenge();
    const expiresAt = new Date(now().getTime() + livenessRules.challengeSeconds * 1000);
    await s.kyc.setChallenge(check.id, prompts, expiresAt);
    return {
      prompts: prompts.map((key) => ({ key, text: promptText[key] })),
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Checks one live frame per prompt, in the challenge's order. Every frame is checked for a single live face, for
   * the expression it was asked to show, and against the ID photo.
   */
  async function submitLiveness(member: ClerkMember, framesBase64: string[]) {
    const { member: row, check } = await s.kyc.state(member.id);
    if (!row || !readyForSelfie(check)) throw conflict("Verify your BVN or NIN first.");
    // Taken before any provider call, so a challenge can never be answered twice.
    const challenge = await s.kyc.takeChallenge(check.id);
    if (!challenge || challenge.expiresAt.getTime() < now().getTime())
      throw conflict("This face check has expired. Start it again.");
    if (framesBase64.length !== challenge.prompts.length)
      throw new AppError("VALIDATION_FAILED", {
        details: [
          { field: "frames", message: `Send ${challenge.prompts.length} frames, one per instruction.` },
        ],
      });

    const number = s.idSecrets.decrypt(check.idNumberEncrypted);
    const frames: FrameResult[] = await Promise.all(
      challenge.prompts.map(async (prompt, i) => {
        const imageBase64 = framesBase64[i] as string;
        // Luxand reads the faces and expression; the identity provider checks liveness and matches the ID photo.
        const [seen, live, face] = await Promise.all([
          s.faceReader.read(imageBase64),
          s.verification.checkLiveness(imageBase64),
          s.verification.matchFace({ method: check.method, number, imageBase64 }),
        ]);
        return { prompt, reading: combineReading(seen, live), ...face };
      }),
    );
    const attempt = check.selfieAttempts + 1;
    const decision = decideLiveness(frames, attempt);
    moveKyc(row.kycStatus, decision.status);
    try {
      await s.kyc.recordLiveness(check.id, member.id, { attempt, ...decision });
    } catch (err) {
      if (err instanceof IdAlreadyApproved) throw conflict(err.message);
      throw err;
    }
    if (decision.status === "approved") {
      await s.setOnboarding(member.id, "setup");
      // The member is verified whatever happens next; if the provider is down, the account is created on retry.
      // The card is issued on first view if it fails here.
      await Promise.all([
        ensureSalaryAccount(member).catch((err: unknown) => opts.onAccountError?.(err)),
        createSplit(s)
          .card(member)
          .catch((err: unknown) => opts.onAccountError?.(err)),
      ]);
    }
    return state(member);
  }

  /** Creates the salary account once a member is approved. Safe to call again: returns the existing one. */
  async function ensureSalaryAccount(member: ClerkMember) {
    const { member: row, check } = await s.kyc.state(member.id);
    if (row?.kycStatus !== "approved" || !row.phoneNumber || check?.status !== "approved")
      throw new AppError("FORBIDDEN", { message: "Verify your identity to get a salary account." });
    const phoneNumber = row.phoneNumber;
    await s.kyc.provisionAccount(member.id, s.salaryAccounts.name, () =>
      s.salaryAccounts.createSalaryAccount({
        customerReference: member.id,
        email: member.email,
        firstName: member.firstName,
        lastName: member.lastName,
        identity: { method: check.method, number: s.idSecrets.decrypt(check.idNumberEncrypted) },
        phoneNumber: localNigerianPhone(phoneNumber),
      }),
    );
    return state(member);
  }

  return { state, saveProfile, submitIdentity, startLiveness, submitLiveness, ensureSalaryAccount };
}
