import { randomInt } from "node:crypto";
import { AppError, type KycDecision, type KycState, onboardingFrom } from "@paysplit/contracts";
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
import { logActivity } from "./activity.js";
import { type EmailInput, sendEmails } from "./email.js";
import {
  type ClerkMember,
  IdAlreadyApproved,
  type Services,
  type StaffNotificationInput,
} from "./services.js";
import { createSplit } from "./split.js";

/** Lookups cost money and can be used to fish for valid numbers, so each member gets a few a day. */
export const identityAttemptsPerDay = 5;

/** Who the audit log says did it. */
export const actor = (staff: ClerkMember) => ({
  actorId: staff.id,
  actorName: `${staff.firstName} ${staff.lastName}`.trim() || staff.email,
});

const conflict = (message: string) => new AppError("CONFLICT", { message });
const idLabel = (m: KycMethod) => m.toUpperCase();

/** A check whose ID number was found and accepted, so the face check can follow. */
const readyForSelfie = (c: KycCheck | null): c is KycCheck =>
  !!c && (c.status === "in_progress" || (c.status === "action_required" && c.selfieAttempts > 0));

/** The test BVN and NIN Dojah publishes for its sandbox. They belong to nobody. */
const sandboxIds = new Set(["22222222222", "70123456789"]);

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

  /** Tells open pages, and sends any email the change queued. A missed message only means a later refresh. */
  const announce = (memberId: string) =>
    s.realtime
      .publish(memberId)
      .catch((err: unknown) => opts.onAccountError?.(err))
      .finally(() =>
        // Emails go out after the answer: a slow mail server must never hold up the member's screen.
        s.background(sendEmails(s, memberId)),
      );

  /** Queues an email about the member's verification. The result is saved already, so a failure here is only logged. */
  const emailResult = (memberId: string, email: EmailInput) =>
    s.email.queue(memberId, email).catch((err: unknown) => opts.onAccountError?.(err));
  const verifiedEmail = (key: string): EmailInput => ({
    key,
    subject: "Your identity is verified",
    body: "Your identity check passed. Your salary account is being set up, and its number will be in PaySplit for you to give your employer. You can now set up how your salary is split.",
    link: "/dashboard",
    follows: "always",
  });

  /** The admin bell. A failure here never stops the member's own check. */
  const tellStaff = (n: StaffNotificationInput) =>
    s.staffNotifications.add(n).catch((err: unknown) => opts.onAccountError?.(err));

  async function state(member: ClerkMember): Promise<KycState> {
    const { member: row, check, account } = await s.kyc.state(member.id);
    // Every page asks for this first, so a new sign-up gets their record and account ID on their first visit.
    if (!row) await s.accounts.ensure(member);
    const status: KycStatus = row?.kycStatus ?? "not_started";
    // Approved, but Clerk couldn't be told at the time: unlock the app now.
    if (status === "approved" && onboardingFrom(member.publicMetadata) === "kyc")
      await s.setOnboarding(member.id, "setup");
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

    // One ID number, one account. Dojah's sandbox has a single BVN and NIN for everyone, so there each member counts as
    // having their own. With live keys these two are ordinary numbers.
    const shared = !s.verification.enforcesNames && sandboxIds.has(input.number);
    const idNumberHash = s.idSecrets.hash(
      input.method,
      shared ? `${input.number}:${member.id}` : input.number,
    );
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
      await announce(member.id);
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
    const prompts = newChallenge(() => randomInt(2 ** 32) / 2 ** 32);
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
        // Face++ reads the faces and expression; the identity provider checks liveness and matches the ID photo.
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
    const after = await (decision.status === "approved" ? welcome(member) : state(member));
    const name = `${member.firstName} ${member.lastName}`.trim();
    if (decision.status === "pending_review")
      await tellStaff({
        kind: "kyc_review",
        memberId: member.id,
        title: `${name} is waiting for review`,
        body: (decision.reason ?? "We couldn't complete their face check after 3 tries.")
          .replace("your face check", "their face check")
          .replace(", so a person will review it.", ". Open their verification to decide."),
      });
    if (decision.status === "pending_review")
      await emailResult(member.id, {
        key: `kyc:${check.id}:review:${attempt}`,
        subject: "Your verification is being reviewed",
        body: "We couldn't confirm your face check automatically, so a person will review it. We'll email you when they decide.",
        link: "/dashboard",
        follows: "always",
      });
    else if (decision.status === "approved")
      await emailResult(member.id, verifiedEmail(`kyc:${check.id}:approved`));
    if (decision.status !== "action_required")
      logActivity(s, {
        category: "activity",
        level: decision.status === "approved" ? "info" : "warning",
        action: decision.status === "approved" ? "kyc_approved" : "kyc_review_needed",
        actorId: member.id,
        actorName: name,
        memberId: member.id,
        detail:
          decision.status === "approved"
            ? `${name} verified their identity: ID and face check passed`
            : `${name}'s face check needs a person: ${decision.reason ?? "3 tries failed"}`,
      });
    if (decision.status === "approved")
      // The bell, as well as the email: the member sees it the moment their page updates.
      await s.money
        .notify(member.id, {
          kind: "account",
          title: "Identity verified",
          body: "Your ID and face check passed. You can now set up how your salary is split and move money.",
          link: "/setup",
        })
        .catch((err: unknown) => opts.onAccountError?.(err));
    if (decision.status === "approved")
      await tellStaff({
        kind: "kyc_approved",
        memberId: member.id,
        title: `${name} is verified`,
        body: "Their ID and face check passed, and their salary account is being opened.",
      });
    await announce(member.id);
    return after;
  }

  /**
   * Unlocks the app for a member who was just approved, and makes their salary account and card. They are verified
   * whatever happens here: each part is done again on a later visit if it fails now.
   */
  async function welcome(member: ClerkMember) {
    const failed = (err: unknown) => opts.onAccountError?.(err);
    await s.setOnboarding(member.id, "setup").catch(failed);
    const unlocked = {
      ...member,
      publicMetadata: { ...(member.publicMetadata as object | null), onboarding: "setup" },
    };
    const split = createSplit(s);
    await Promise.all([
      ensureSalaryAccount(unlocked).catch(failed),
      split.card(unlocked.id).catch(failed),
      // Anyone who set up their split before this is done now, so nothing is left to unlock.
      split.setup(unlocked.id).catch(failed),
    ]);
    return state(unlocked);
  }

  /** A member of staff decides a check that needs a person. */
  async function review(staff: ClerkMember, memberId: string, input: KycDecision) {
    if (staff.id === memberId)
      throw new AppError("FORBIDDEN", { message: "You can't review your own verification." });
    const [member, { member: row, check }] = await Promise.all([
      s.getMember(memberId),
      s.kyc.state(memberId),
    ]);
    if (!member || !row || !check) throw new AppError("NOT_FOUND");
    const decided = "This member isn't waiting for a review. Someone may have decided already.";
    if (row.kycStatus !== "pending_review") throw conflict(decided);
    const [status, action] = (
      {
        approve: ["approved", "kyc_approved"],
        retry: ["action_required", "kyc_retry_asked"],
        reject: ["rejected", "kyc_rejected"],
      } as const
    )[input.decision];
    moveKyc(row.kycStatus, status);
    const reason = input.decision === "approve" ? null : input.reason;
    const saved = await s.kyc
      .recordReview(
        check.id,
        memberId,
        { status, reason },
        { ...actor(staff), action, memberId, detail: reason },
      )
      .catch((err: unknown) => {
        throw err instanceof IdAlreadyApproved ? conflict(err.message) : err;
      });
    if (!saved) throw conflict(decided);
    if (status !== "approved") {
      await emailResult(
        memberId,
        status === "rejected"
          ? {
              key: `kyc:${check.id}:rejected`,
              subject: "Your verification wasn't approved",
              body: `A person reviewed your verification and couldn't approve it.\nReason: ${reason ?? "Not given."}`,
              link: "/dashboard",
              follows: "always",
            }
          : {
              key: `kyc:${check.id}:retry:${check.selfieAttempts}`,
              subject: "Please try your verification again",
              body: `A person reviewed your verification and asked you to try the face check again.\nReason: ${reason ?? "Not given."}`,
              link: "/dashboard",
              follows: "always",
            },
      );
      await announce(memberId);
      return;
    }
    await emailResult(memberId, verifiedEmail(`kyc:${check.id}:approved`));
    await welcome(member);
    // The decision is saved, so failing to announce it must not look like it failed.
    await s.money
      .notify(memberId, {
        kind: "account",
        title: "Identity verified",
        body: "Your review is done. You can set up how your salary is split.",
        link: "/setup",
      })
      .catch((err: unknown) => opts.onAccountError?.(err));
    await announce(memberId);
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

  return { state, saveProfile, submitIdentity, startLiveness, submitLiveness, ensureSalaryAccount, review };
}
