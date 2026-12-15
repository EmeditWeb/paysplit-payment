import { DomainError } from "./errors.js";

/**
 * Where a member is in identity verification. The PRD's statuses:
 *   not_started → in_progress (ID number found, selfie next) → approved
 *   action_required: the member must do something (retake the selfie, fix their name)
 *   pending_review: a person has to look (borderline selfie, repeated failures)
 *   rejected and reverification_required are set by an admin.
 */
export const kycStatuses = [
  "not_started",
  "in_progress",
  "pending_review",
  "action_required",
  "approved",
  "rejected",
  "reverification_required",
] as const;
export type KycStatus = (typeof kycStatuses)[number];
export type KycMethod = "bvn" | "nin";

const moves: Record<KycStatus, readonly KycStatus[]> = {
  not_started: ["in_progress", "action_required"],
  in_progress: ["in_progress", "approved", "pending_review", "action_required"],
  action_required: ["in_progress", "action_required", "approved", "pending_review"],
  pending_review: ["approved", "rejected", "action_required"],
  approved: ["reverification_required"],
  rejected: [],
  reverification_required: ["in_progress", "action_required"],
};

export function moveKyc(from: KycStatus, to: KycStatus): KycStatus {
  if (!moves[from].includes(to))
    throw new DomainError("INVALID_TRANSITION", `Verification cannot go from ${from} to ${to}.`);
  return to;
}

/** Can the member submit an ID number now? */
export const canSubmitIdentity = (s: KycStatus) =>
  s === "not_started" || s === "in_progress" || s === "action_required" || s === "reverification_required";

/** 11 digits, shown as 222****2222. The full number is never shown or logged. */
export function maskIdNumber(number: string): string {
  if (!/^\d{11}$/.test(number)) throw new DomainError("INVALID_RULE", "An ID number has 11 digits.");
  return `${number.slice(0, 3)}****${number.slice(-4)}`;
}

const tokens = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((t) => t.length > 1);

/**
 * Does the name the member signed up with belong to the ID record? Both their first and last names must appear among
 * the record's names, in any order (records often swap first and last, or put a middle name first).
 */
export function namesMatch(
  member: { firstName: string; lastName: string },
  record: { firstName: string; lastName: string; middleName?: string | null },
): boolean {
  const recordNames = new Set([record.firstName, record.lastName, record.middleName ?? ""].flatMap(tokens));
  const first = tokens(member.firstName);
  const last = tokens(member.lastName);
  if (first.length === 0 || last.length === 0) return false;
  return [...first, ...last].every((t) => recordNames.has(t));
}

export const livenessRules = {
  /** Every frame must match the ID photo at least this well to approve. */
  approveMatch: 90,
  /** A frame below approveMatch but at least this goes to a person. */
  reviewMatch: 70,
  /** Dojah's live-person probability, 0 to 100, that every frame must reach. */
  liveProbability: 90,
  maxAttempts: 3,
  /** A challenge must be answered this quickly, and only once. */
  challengeSeconds: 120,
} as const;

/** What the member is asked to do for each frame. The server checks each frame actually shows it. */
export const livenessPrompts = ["neutral", "smile", "mouth_open"] as const;
export type LivenessPrompt = (typeof livenessPrompts)[number];
export const promptText: Record<LivenessPrompt, string> = {
  neutral: "Look straight at the camera with a neutral face",
  smile: "Smile",
  mouth_open: "Open your mouth",
};

const promptNames: Record<LivenessPrompt, string> = {
  neutral: "a neutral face",
  smile: "a smile",
  mouth_open: "an open mouth",
};

/**
 * A random order of every prompt, so frames recorded earlier can't be replayed in the expected order. `random` gives a
 * number from 0 up to 1; the API passes a secure random source, never Math.random.
 */
export function newChallenge(random: () => number): LivenessPrompt[] {
  const order = [...livenessPrompts];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j] as LivenessPrompt, order[i] as LivenessPrompt];
  }
  return order;
}

/** What a face reader sees in one frame. */
export type FaceReading = { faceCount: number; smiling: boolean; mouthOpen: boolean };
/** Whether a frame shows a live person rather than a photo or screen. */
export type LiveCheck = { live: boolean /** 0 to 100 */; liveProbability: number };

/** Reads faces and expressions from a frame. Implemented by Face++; tests use fakes. */
export interface FaceReader {
  readonly name: "facepp";
  read(imageBase64: string): Promise<FaceReading>;
}

/** Everything known about one frame: the face reader's view plus the live-person check. */
export function combineReading(face: FaceReading, live: LiveCheck): LivenessReading {
  return {
    faceDetected: face.faceCount > 0,
    multipleFaces: face.faceCount > 1,
    smiling: face.smiling,
    mouthOpen: face.mouthOpen,
    ...live,
  };
}

export type LivenessReading = {
  faceDetected: boolean;
  multipleFaces: boolean;
  live: boolean;
  /** 0 to 100 */
  liveProbability: number;
  smiling: boolean;
  mouthOpen: boolean;
};

export type FrameResult = {
  prompt: LivenessPrompt;
  reading: LivenessReading;
  match: boolean;
  confidence: number;
};

/** Does the frame show what its prompt asked for? */
export function followsPrompt(prompt: LivenessPrompt, r: LivenessReading): boolean {
  if (prompt === "smile") return r.smiling;
  if (prompt === "mouth_open") return r.mouthOpen;
  return !r.smiling && !r.mouthOpen;
}

export type LivenessDecision = {
  status: "approved" | "pending_review" | "action_required";
  reason: string | null;
  /** The weakest face match across the frames, kept for review. */
  lowestMatch: number;
};

/**
 * What a set of frames means. Approval needs every frame to hold one live face, follow its prompt and match the ID
 * photo. A clear problem asks for another try; a near miss, or running out of tries, goes to a person rather than
 * locking the member out.
 */
export function decideLiveness(frames: readonly FrameResult[], attempt: number): LivenessDecision {
  if (frames.length !== livenessPrompts.length)
    throw new DomainError("INVALID_RULE", `Expected ${livenessPrompts.length} frames.`);
  const lowestMatch = Math.min(...frames.map((f) => (f.match ? f.confidence : Math.min(f.confidence, 0))));
  const lastTry = attempt >= livenessRules.maxAttempts;
  /** `cause` says what went wrong on the last try, so the person reviewing knows what to look at. */
  const retry = (reason: string, cause: string): LivenessDecision =>
    lastTry
      ? {
          status: "pending_review",
          reason: `We couldn't complete your face check (${cause}), so a person will review it.`,
          lowestMatch,
        }
      : { status: "action_required", reason, lowestMatch };

  if (frames.some((f) => !f.reading.faceDetected || f.reading.multipleFaces))
    return retry(
      "Keep only your face in the oval, in good light, for every step.",
      "no clear single face in every picture",
    );
  if (frames.some((f) => !f.reading.live || f.reading.liveProbability < livenessRules.liveProbability))
    return retry(
      "We couldn't confirm a live person. Use your own camera, in good light, and try again.",
      "a live person wasn't confirmed",
    );
  const missed = frames.filter((f) => !followsPrompt(f.prompt, f.reading)).map((f) => promptNames[f.prompt]);
  if (missed.length > 0)
    return retry(
      "Follow each instruction on the screen as it appears, then try again.",
      `not seen: ${missed.join(", ")}`,
    );
  if (frames.every((f) => f.match && f.confidence >= livenessRules.approveMatch))
    return { status: "approved", reason: null, lowestMatch };
  if (frames.every((f) => f.confidence >= livenessRules.reviewMatch))
    return { status: "pending_review", reason: "Your face check needs a quick manual review.", lowestMatch };
  return retry(
    "Your face didn't match your ID photo. Try again in good light, facing the camera.",
    "the face didn't match the ID photo",
  );
}

/** What a verification provider gives back. Implemented by Dojah; tests use fakes. */
export type IdentityRecord = {
  firstName: string;
  lastName: string;
  middleName: string | null;
  dateOfBirth: string | null;
  phoneNumber: string | null;
};

export interface VerificationProvider {
  readonly name: "dojah";
  /** false in a sandbox, where every ID number returns the same made-up person, so names can't be enforced. */
  readonly enforcesNames: boolean;
  /** null when the provider has no record for the number. */
  lookup(input: { method: KycMethod; number: string }): Promise<IdentityRecord | null>;
  /** Is this frame a live person rather than a photo or a screen? */
  checkLiveness(imageBase64: string): Promise<LiveCheck>;
  /** Compares a frame with the photo on the ID record. Confidence is 0 to 100. */
  matchFace(input: { method: KycMethod; number: string; imageBase64: string }): Promise<{
    match: boolean;
    confidence: number;
  }>;
}

/**
 * Nigerian mobile numbers in any common form (08031234567, 8031234567, 2348031234567, +234 803 123 4567) to
 * E.164 (+2348031234567). Mobile numbers start 7, 8 or 9 after the leading 0. null when it isn't one.
 */
export function normalizeNigerianPhone(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, "").replace(/^\+/, "");
  if (!/^\d+$/.test(digits)) return null;
  const national = digits.startsWith("234")
    ? digits.slice(3)
    : digits.startsWith("0")
      ? digits.slice(1)
      : digits;
  return /^[789][01]\d{8}$/.test(national) ? `+234${national}` : null;
}

/** +2348031234567 → 08031234567, the form Nigerian providers expect. */
export const localNigerianPhone = (e164: string) => `0${e164.slice(4)}`;

export const maskPhone = (e164: string) => `••••••••${e164.slice(-2)}`;
