import { z } from "zod";

/** A second check at sign-in: a code from an authenticator app, or one of the saved backup codes. */

export const TwoFactorState = z.object({
  enabled: z.boolean(),
  /** false when this sign-in still has to give a code. Everything else is refused until it does. */
  passed: z.boolean(),
});
export type TwoFactorState = z.infer<typeof TwoFactorState>;

export const TwoFactorSetup = z.object({
  /** For typing in by hand, in groups of four. */
  setupKey: z.string(),
  /** What the QR code holds. */
  uri: z.string(),
});
export type TwoFactorSetup = z.infer<typeof TwoFactorSetup>;

const totp = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6 digits from your app.");
export const AuthenticatorCode = z.object({ code: totp });
export const TwoFactorCode = z.discriminatedUnion("method", [
  z.object({ method: z.literal("totp"), code: totp }),
  z.object({ method: z.literal("backup_code"), code: z.string().trim().min(1, "Enter a code.").max(40) }),
]);
export type TwoFactorCode = z.infer<typeof TwoFactorCode>;

/** Shown once. We keep only hashes, so they can't be shown again. */
export const BackupCodes = z.object({ codes: z.array(z.string()) });
export type BackupCodes = z.infer<typeof BackupCodes>;
