import { AppError, type BackupCodes, type TwoFactorCode, type TwoFactorSetup } from "@paysplit/contracts";
import { logActivity } from "./activity.js";
import { emailAfter } from "./email.js";
import type { ClerkMember, Services, Session } from "./services.js";
import { matchStep, newBackupCodes, newSecret, setupUri, tidyBackupCode } from "./totp.js";

/** How long ago the member may have given their password to still turn this on without giving it again. */
const freshMinutes = 10;
const wrong = (message: string) =>
  new AppError("VALIDATION_FAILED", { details: [{ field: "code", message }] });

/**
 * Our own two-factor check. The key is kept encrypted and backup codes only as hashes. A sign-in that gave a code is
 * remembered by its Clerk session id, so signing in again always asks again.
 */
export function createTwoFactor(s: Services, opts: { now?: () => Date } = {}) {
  const now = opts.now ?? (() => new Date());
  const hash = (memberId: string, code: string) =>
    s.idSecrets.hash("backup-code", `${memberId}:${tidyBackupCode(code)}`);
  const freshCodes = (memberId: string) => {
    const codes = newBackupCodes();
    return { codes, hashes: codes.map((code) => hash(memberId, code)) };
  };

  /** The change is already saved, so nobody waits for this and failing to announce it doesn't fail the request. */
  const tell = (memberId: string, title: string, body: string) => {
    logActivity(s, { category: "auth", action: "security_change", memberId, detail: title });
    emailAfter(s, memberId, {
      key: `security:${memberId}:${crypto.randomUUID()}`,
      subject: title,
      body: `${body}\nIf this wasn't you, change your password now and contact PaySplit support.`,
      link: "/settings",
      follows: "security",
    });
    s.background(
      s.money
        .notify(memberId, { kind: "account", title, body, link: "/settings?tab=security" })
        .then(() => s.realtime.publish(memberId))
        .catch(() => {}),
    );
  };

  /** Accepts a current code or an unused backup code, and uses it up. Throws when it is neither. */
  async function check(memberId: string, { method, code }: TwoFactorCode) {
    const row = await s.twoFactor.find(memberId);
    if (!row?.confirmedAt)
      throw new AppError("CONFLICT", { message: "Two-factor authentication is not turned on." });
    if (method === "backup_code") {
      if (!(await s.twoFactor.useBackupCode(memberId, hash(memberId, code))))
        throw wrong("That backup code isn't right, or it was already used.");
      return;
    }
    const step = matchStep(s.idSecrets.decrypt(row.secretEncrypted), code, now());
    if (step === null) throw wrong("That code isn't right. Enter the one showing now.");
    // Someone who saw the code typed can't use it again.
    if (!(await s.twoFactor.useStep(memberId, step)))
      throw wrong("That code was already used. Wait for the next one.");
  }

  return {
    state: (session: Session) => s.twoFactor.state(session.userId, session.id),

    /** A new key to add to an authenticator app. Nothing is turned on until a code from it is confirmed. */
    async start(member: ClerkMember, session: Session): Promise<TwoFactorSetup> {
      // Someone at an unlocked screen must not be able to lock the owner out.
      if (session.passwordMinutesAgo === null || session.passwordMinutesAgo > freshMinutes)
        throw new AppError("CONFIRM_IDENTITY");
      await s.accounts.ensure(member);
      const secret = newSecret();
      if (!(await s.twoFactor.begin(member.id, s.idSecrets.encrypt(secret))))
        throw new AppError("CONFLICT", { message: "Two-factor authentication is already on." });
      return { setupKey: secret.replace(/(.{4})(?=.)/g, "$1 "), uri: setupUri(secret, member.email) };
    },

    async confirm(session: Session, code: string): Promise<BackupCodes> {
      const row = await s.twoFactor.find(session.userId);
      if (!row || row.confirmedAt) throw new AppError("CONFLICT", { message: "Start the setup again." });
      const step = matchStep(s.idSecrets.decrypt(row.secretEncrypted), code, now());
      if (step === null)
        throw wrong("That code isn't right. Check that your phone's time is set automatically.");
      const { codes, hashes } = freshCodes(session.userId);
      const on = await s.twoFactor.turnOn(session.userId, {
        secretEncrypted: row.secretEncrypted,
        step,
        codeHashes: hashes,
        sessionId: session.id,
      });
      if (!on) throw new AppError("CONFLICT", { message: "Start the setup again." });
      tell(session.userId, "Two-factor authentication is on", "We'll ask for a code each time you sign in.");
      return { codes };
    },

    /** The check at sign-in. */
    async verify(session: Session, input: TwoFactorCode) {
      await check(session.userId, input);
      await s.twoFactor.pass(session.userId, session.id);
      if (input.method === "backup_code")
        tell(
          session.userId,
          "A backup code was used",
          "Someone signed in with one of your backup codes. If it wasn't you, change your password.",
        );
    },

    async newCodes(session: Session, input: TwoFactorCode): Promise<BackupCodes> {
      await check(session.userId, input);
      const { codes, hashes } = freshCodes(session.userId);
      await s.twoFactor.replaceBackupCodes(session.userId, hashes);
      tell(session.userId, "New backup codes made", "Your old backup codes no longer work.");
      return { codes };
    },

    async turnOff(session: Session, input: TwoFactorCode) {
      await check(session.userId, input);
      await s.twoFactor.turnOff(session.userId);
      tell(
        session.userId,
        "Two-factor authentication is off",
        "If this wasn't you, change your password and turn it on again.",
      );
    },
  };
}
