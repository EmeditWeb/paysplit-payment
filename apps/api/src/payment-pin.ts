import { AppError, type PaymentPinState } from "@paysplit/contracts";
import { logActivity } from "./activity.js";
import { emailAfter } from "./email.js";
import type { ClerkMember, Services, Session } from "./services.js";

/** Setting or changing the PIN needs the password given in the last ten minutes, like turning on two-factor. */
const freshMinutes = 10;
const replaceMinutes = 2;

const lagosTime = (at: Date) =>
  at.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

export function createPaymentPin(s: Services) {
  // Keyed with the server's secret, so a copy of the database alone can't be tried against all 10,000 PINs.
  const hash = (memberId: string, pin: string) => s.idSecrets.hash("payment-pin", `${memberId}:${pin}`);

  return {
    async state(memberId: string): Promise<PaymentPinState> {
      const { set, lockedUntil } = await s.paymentPins.state(memberId);
      return { set, lockedUntil: lockedUntil && lockedUntil > new Date() ? lockedUntil.toISOString() : null };
    },

    /** Sets a first PIN, or a new one after "Forgot PIN". */
    async set(member: ClerkMember, session: Session, pin: string) {
      // Someone at an unlocked screen must not be able to choose a PIN and move the owner's money.
      // Replacing a PIN (for example a forgotten one) asks for the password again unless it was given moments ago.
      const { set } = await s.paymentPins.state(member.id);
      const limit = set ? replaceMinutes : freshMinutes;
      if (session.passwordMinutesAgo === null || session.passwordMinutesAgo > limit)
        throw new AppError("CONFIRM_IDENTITY");
      await s.accounts.ensure(member);
      await s.paymentPins.save(member.id, hash(member.id, pin));
      logActivity(s, {
        category: "auth",
        action: "security_change",
        memberId: member.id,
        detail: set ? "Payment PIN changed" : "Payment PIN set",
      });
      emailAfter(s, member.id, {
        key: `security:${member.id}:${crypto.randomUUID()}`,
        subject: set ? "Your payment PIN was changed" : "Your payment PIN is set",
        body: `${set ? "Your PaySplit payment PIN was changed." : "You set your PaySplit payment PIN. You'll need it to move money."}\nIf this wasn't you, change your password now and set a new PIN.`,
        link: "/settings",
        follows: "security",
      });
    },

    /** Throws unless `pin` is the member's PIN. A wrong one counts towards the 30-minute lock. */
    async verify(memberId: string, pin: string | undefined) {
      if (!pin || !/^\d{4}$/.test(pin)) {
        const { set } = await s.paymentPins.state(memberId);
        throw new AppError(set ? "PAYMENT_PIN_REQUIRED" : "PAYMENT_PIN_NOT_SET");
      }
      const result = await s.paymentPins.check(memberId, hash(memberId, pin));
      if (result === "ok") return;
      if (result === "not_set") throw new AppError("PAYMENT_PIN_NOT_SET");
      if ("lockedUntil" in result) {
        logActivity(s, {
          category: "auth",
          level: "warning",
          action: "security_change",
          memberId,
          detail: "Payment PIN locked for 30 minutes after 5 wrong tries",
        });
        emailAfter(s, memberId, {
          key: `pin-locked:${memberId}:${result.lockedUntil.toISOString()}`,
          subject: "Payments are locked for 30 minutes",
          body: `Someone entered a wrong payment PIN 5 times, so money can't move from your account until ${lagosTime(result.lockedUntil)}.\nIf this wasn't you, change your password now and turn on two-factor authentication.`,
          link: "/settings",
          follows: "always",
        });
        throw new AppError("PAYMENT_PIN_LOCKED", {
          message: `Too many wrong PINs. Money can't move until ${lagosTime(result.lockedUntil)}.`,
        });
      }
      throw new AppError("PAYMENT_PIN_WRONG", {
        message:
          result.triesLeft === 1
            ? "That PIN isn't right. 1 more wrong PIN locks payments for 30 minutes."
            : `That PIN isn't right. ${result.triesLeft} tries left.`,
      });
    },
  };
}
