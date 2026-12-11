import { AppError, can, type Permission, roleFrom } from "@paysplit/contracts";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../app.js";
import { checkLimit } from "../limits.js";
import type { ClerkMember, Services, Session } from "../services.js";

export type SessionEnv = AppEnv & { Variables: AppEnv["Variables"] & { userId: string; session: Session } };
/** `member` is the whole Clerk profile, which takes a call to Clerk. Use it only where names, email or role matter. */
export type MemberEnv = SessionEnv & { Variables: SessionEnv["Variables"] & { member: ClerkMember } };

/**
 * The sign-in behind the request's bearer token, or a 401. Every signed-in route comes through here, staff ones too, so
 * the limits and the two-factor check can't be missed. `beforeCode` is only for giving that code.
 */
async function authenticate(
  services: Services | undefined,
  c: Context,
  { beforeCode } = { beforeCode: false },
): Promise<string> {
  if (!services) throw new AppError("SERVICE_UNAVAILABLE");
  const token = c.req.header("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  const session = token ? await services.verifySession(token) : null;
  if (!session) throw new AppError("UNAUTHENTICATED");
  const [, { passed }] = await Promise.all([
    checkLimit(services, c, session.userId),
    beforeCode ? { passed: true } : services.twoFactor.state(session.userId, session.id),
  ]);
  if (!passed) throw new AppError("TWO_FACTOR_REQUIRED");
  c.set("userId", session.userId);
  c.set("session", session);
  return session.userId;
}

export async function loadMember(services: Services, userId: string): Promise<ClerkMember> {
  const member = await services.getMember(userId);
  if (!member) throw new AppError("UNAUTHENTICATED");
  return member;
}

/** Requires a valid Clerk session token; puts the user id on the context. */
export const requireSession = (services: Services | undefined, opts?: { beforeCode: boolean }) =>
  createMiddleware<SessionEnv>(async (c, next) => {
    await authenticate(services, c, opts);
    await next();
  });

/** requireSession, plus the member's Clerk profile (names and email are needed for KYC). */
export const requireMember = (services: Services | undefined) =>
  createMiddleware<MemberEnv>(async (c, next) => {
    const userId = await authenticate(services, c);
    c.set("member", await loadMember(services as Services, userId));
    await next();
  });

/**
 * A signed-in member with their own record, verified or not. Enough to set up wallets, beneficiaries and rules and to
 * look around; anything that moves money also needs `requireVerified`.
 */
export const requireAccount = (services: Services | undefined) =>
  createMiddleware<SessionEnv>(async (c, next) => {
    const userId = await authenticate(services, c);
    const s = services as Services;
    // Clerk is only asked on a member's first visit.
    if (!(await s.accounts.exists(userId))) await s.accounts.ensure(await loadMember(s, userId));
    await next();
  });

/** Staff only: the role comes from Clerk metadata, which members can't change. */
export const requirePermission = (services: Services | undefined, permission: Permission) =>
  createMiddleware<MemberEnv>(async (c, next) => {
    const userId = await authenticate(services, c);
    const member = await loadMember(services as Services, userId);
    if (!can(roleFrom(member.publicMetadata), permission)) throw new AppError("FORBIDDEN");
    c.set("member", member);
    await next();
  });

/**
 * The backend eligibility guard: only members whose identity is approved get through. Every route that moves money
 * uses it, so a locked button can't be bypassed by calling the API directly.
 */
export const requireVerified = (services: Services | undefined) =>
  createMiddleware<SessionEnv>(async (c, next) => {
    const userId = await authenticate(services, c);
    const { member: row } = await (services as Services).kyc.state(userId);
    if (row?.kycStatus !== "approved")
      throw new AppError("FORBIDDEN", { message: "Verify your identity to use this." });
    await next();
  });
