import { createClerkClient, verifyToken } from "@clerk/backend";
import { and, type Db, eq, files } from "@paysplit/db";
import { del, put } from "@vercel/blob";
import { createKycStore } from "./kyc-store.js";
import type { Services } from "./services.js";

const yearInSeconds = 60 * 60 * 24 * 365;

export function createServices(
  opts: {
    db: Db;
    clerkSecretKey: string;
    blobToken: string;
    authorizedParties: string[];
  } & Pick<Services, "verification" | "salaryAccounts" | "idSecrets">,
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
        return claims.sub;
      } catch {
        return null;
      }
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
      } catch {
        return null;
      }
    },
    verification: opts.verification,
    salaryAccounts: opts.salaryAccounts,
    idSecrets: opts.idSecrets,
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
