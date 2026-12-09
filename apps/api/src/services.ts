import type { OnboardingStage } from "@paysplit/contracts";
import type { FileRecord, KycCheck, Member, SalaryAccountRow } from "@paysplit/db";
import type {
  KycStatus,
  LivenessPrompt,
  SalaryAccount,
  SalaryAccountProvider,
  VerificationProvider,
} from "@paysplit/domain";
import type { IdSecrets } from "./secrets.js";

/** What the API needs from the outside world. Real implementations live in adapters.ts; tests pass fakes. */
export type ClerkMember = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  publicMetadata: unknown;
};

export type NewAvatar = Omit<FileRecord, "id" | "purpose" | "createdAt">;

export type Services = {
  /** The Clerk user id behind a session token, or null if the token is missing, expired or forged. */
  verifySession(token: string): Promise<string | null>;
  getMember(userId: string): Promise<ClerkMember | null>;
  /** Mirrors the current photo URL into Clerk so every signed-in page can show it without a database call. */
  setAvatarUrl(userId: string, url: string | null): Promise<void>;
  avatars: {
    find(ownerId: string): Promise<FileRecord | null>;
    save(avatar: NewAvatar): Promise<FileRecord>;
    remove(ownerId: string): Promise<void>;
  };
  /** Mirrors the onboarding stage into Clerk, which the web app reads to lock and unlock features. */
  setOnboarding(userId: string, stage: OnboardingStage): Promise<void>;
  kyc: KycStore;
  verification: VerificationProvider;
  salaryAccounts: SalaryAccountProvider;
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

export type KycStore = {
  /** The member row (null before the profile step), their latest check, and their salary account. */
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
   * Returns the member's salary account, creating it with `create` if there is none. Holds a lock on the member
   * row for the whole call, so two requests at once can't both create one (Flutterwave doesn't deduplicate).
   */
  provisionAccount(
    memberId: string,
    provider: SalaryAccountProvider["name"],
    create: () => Promise<SalaryAccount>,
  ): Promise<SalaryAccountRow>;
};

export class IdAlreadyApproved extends Error {
  constructor() {
    super("This ID number is already verified on another account.");
    this.name = "IdAlreadyApproved";
  }
}
