import { createClerkClient, verifyToken } from "@clerk/backend";
import {
  isClerkAPIResponseError,
  TokenVerificationErrorReason as Reason,
  TokenVerificationError,
} from "@clerk/backend/errors";
import { AppError } from "@paysplit/contracts";
import { and, type Db, eq, files } from "@paysplit/db";
import { del, put } from "@vercel/blob";
import { waitUntil } from "@vercel/functions";
import { createAccountStore } from "./account-store.js";
import { createAdminStore } from "./admin-store.js";
import { createEmailStore } from "./email.js";
import { createKycStore } from "./kyc-store.js";
import { createRequestCounter } from "./limits.js";
import { createMoneyStore } from "./money-store.js";
import { createPaymentPinStore } from "./payment-pin-store.js";
import type { Services } from "./services.js";
import { createSplitStore } from "./split-store.js";
import { createStaffNotificationStore } from "./staff-notification-store.js";
import { createTwoFactorStore } from "./two-factor-store.js";

const yearInSeconds = 60 * 60 * 24 * 365;

/** Reasons that mean the token itself is no good. Anything else is a problem reaching Clerk, not a signed-out member. */
const badSession = new Set<string>([
  Reason.TokenExpired,
  Reason.TokenInvalid,
  Reason.TokenInvalidAlgorithm,
  Reason.TokenInvalidAuthorizedParties,
  Reason.TokenInvalidIssuer,
  Reason.TokenInvalidSignature,
  Reason.TokenNotActiveYet,
  Reason.TokenIatInTheFuture,
  Reason.JWKKidMismatch,
]);

/** Still refuses the request, but as "try again", and keeps the real reason for the log. */
const unavailable = (cause: unknown) => Object.assign(new AppError("SERVICE_UNAVAILABLE"), { cause });

export function createServices(
  opts: {
    db: Db;
    clerkSecretKey: string;
    blobToken: string;
    authorizedParties: string[];
  } & Pick<
    Services,
    | "verification"
    | "faceReader"
    | "salaryAccounts"
    | "banks"
    | "payments"
    | "realtime"
    | "testAccount"
    | "cards"
    | "idSecrets"
    | "mailer"
  >,
): Services {
  const clerk = createClerkClient({ secretKey: opts.clerkSecretKey });
  return {
    async verifySession(token) {
      try {
        const claims = await verifyToken(token, {
          secretKey: opts.clerkSecretKey,
          // Only tokens minted for our own web and admin apps are accepted.
          authorizedParties: opts.authorizedParties,
        });
        const [password = -1] = claims.fva ?? [];
        return {
          id: claims.sid,
          userId: claims.sub,
          // Clerk says -1 for "never".
          passwordMinutesAgo: password < 0 ? null : password,
        };
      } catch (err) {
        if (err instanceof TokenVerificationError && badSession.has(err.reason)) return null;
        throw unavailable(err);
      }
    },
    async signInPlace(sessionId) {
      // Clerk fills in a new session's device and city a moment after the sign-in, so ask a few times.
      for (const wait of [0, 1000, 2000, 4000]) {
        if (wait) await new Promise((r) => setTimeout(r, wait));
        try {
          const { latestActivity: a } = await clerk.sessions.getSession(sessionId);
          const device = [a?.browserName, a?.deviceType].filter(Boolean).join(" on ");
          const city = [a?.city, a?.country].filter(Boolean).join(", ");
          if (device || city) return { device: device || null, city: city || null };
        } catch {
          // Try again; give up quietly after the last wait.
        }
      }
      return { device: null, city: null };
    },
    async getMember(userId) {
      try {
        const user = await clerk.users.getUser(userId);
        return {
          id: user.id,
          firstName: user.firstName ?? "",
          lastName: user.lastName ?? "",
          email: user.primaryEmailAddress?.emailAddress ?? "",
          publicMetadata: user.publicMetadata,
        };
      } catch (err) {
        if (isClerkAPIResponseError(err) && err.status === 404) return null;
        throw unavailable(err);
      }
    },
    countRequest: createRequestCounter(opts.db),
    background: waitUntil,
    verification: opts.verification,
    faceReader: opts.faceReader,
    salaryAccounts: opts.salaryAccounts,
    split: createSplitStore(opts.db),
    banks: opts.banks,
    money: createMoneyStore(opts.db),
    email: createEmailStore(opts.db),
    mailer: opts.mailer,
    payments: opts.payments,
    realtime: opts.realtime,
    testAccount: opts.testAccount,
    cards: opts.cards,
    idSecrets: opts.idSecrets,
    // A missed message only means admin pages show the new member on the next load.
    accounts: createAccountStore(opts.db, (id) => opts.realtime.publish(id).catch(() => {})),
    twoFactor: createTwoFactorStore(opts.db),
    paymentPins: createPaymentPinStore(opts.db),
    staffNotifications: createStaffNotificationStore(opts.db),
    admin: createAdminStore(opts.db),
    kyc: createKycStore(opts.db),
    async setOnboarding(userId, stage) {
      await clerk.users.updateUserMetadata(userId, { publicMetadata: { onboarding: stage } });
    },
    async setAvatarUrl(userId, url) {
      // Clerk merges metadata, so role and onboarding are kept; null removes the key.
      await clerk.users.updateUserMetadata(userId, { publicMetadata: { avatarUrl: url } });
    },
    avatars: {
      async find(ownerId) {
        const [row] = await opts.db
          .select()
          .from(files)
          .where(and(eq(files.ownerId, ownerId), eq(files.purpose, "avatar")))
          .limit(1);
        return row ?? null;
      },
      async save(avatar) {
        const values = { ...avatar, purpose: "avatar" as const };
        const [row] = await opts.db
          .insert(files)
          .values(values)
          .onConflictDoUpdate({
            target: files.ownerId,
            targetWhere: eq(files.purpose, "avatar"),
            set: { ...avatar, createdAt: new Date() },
          })
          .returning();
        if (!row) throw new Error("avatar upsert returned no row");
        return row;
      },
      async remove(ownerId) {
        await opts.db.delete(files).where(and(eq(files.ownerId, ownerId), eq(files.purpose, "avatar")));
      },
    },
    storage: {
      async put(pathname, data, contentType) {
        // The pathname carries a content hash, so a URL never changes meaning and can be cached for a year.
        const blob = await put(pathname, data, {
          access: "public",
          contentType,
          token: opts.blobToken,
          addRandomSuffix: false,
          allowOverwrite: true,
          cacheControlMaxAge: yearInSeconds,
        });
        return { url: blob.url };
      },
      async remove(url) {
        await del(url, { token: opts.blobToken });
      },
    },
  };
}
