import { AppError, can, type Permission, roleFrom } from "@paysplit/contracts";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../app.js";
import { checkLimit } from "../limits.js";
import type { ClerkMember, Services } from "../services.js";

export type SessionEnv = AppEnv & { Variables: AppEnv["Variables"] & { userId: string } };
export type MemberEnv = SessionEnv & { Variables: SessionEnv["Variables"] & { member: ClerkMember } };

/** The Clerk user behind the request's bearer token, or a 401. Every signed-in route comes through here, so limits do too. */
async function authenticate(services: Services | undefined, c: Context): Promise<string> {
  if (!services) throw new AppError("SERVICE_UNAVAILABLE");
  const token = c.req.header("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  const userId = token ? await services.verifySession(token) : null;
  if (!userId) throw new AppError("UNAUTHENTICATED");
  await checkLimit(services, c, userId);
  return userId;
}

async function loadMember(services: Services, userId: string): Promise<ClerkMember> {
  const member = await services.getMember(userId);
  if (!member) throw new AppError("UNAUTHENTICATED");
  return member;
}

/** Requires a valid Clerk session token; puts the user id on the context. */
export const requireSession = (services: Services | undefined) =>
  createMiddleware<SessionEnv>(async (c, next) => {
    c.set("userId", await authenticate(services, c));
    await next();
  });

/** requireSession, plus the member's Clerk profile (names and email are needed for KYC). */
export const requireMember = (services: Services | undefined) =>
  createMiddleware<MemberEnv>(async (c, next) => {
    const userId = await authenticate(services, c);
    c.set("userId", userId);
    c.set("member", await loadMember(services as Services, userId));
    await next();
  });

/** Staff only: the role comes from Clerk metadata, which members can't change. */
export const requirePermission = (services: Services | undefined, permission: Permission) =>
  createMiddleware<MemberEnv>(async (c, next) => {
    const userId = await authenticate(services, c);
    const member = await loadMember(services as Services, userId);
    if (!can(roleFrom(member.publicMetadata), permission)) throw new AppError("FORBIDDEN");
    c.set("userId", userId);
    c.set("member", member);
    await next();
  });

/**
 * The backend eligibility guard: only members whose identity is approved get through. Every route that moves money
 * or sets up splits uses it, so a locked button can't be bypassed by calling the API directly.
 */
export const requireVerified = (services: Services | undefined) =>
  createMiddleware<MemberEnv>(async (c, next) => {
    const userId = await authenticate(services, c);
    const s = services as Services;
    const { member: row } = await s.kyc.state(userId);
    if (row?.kycStatus !== "approved")
      throw new AppError("FORBIDDEN", { message: "Verify your identity to use this." });
    c.set("userId", userId);
    c.set("member", await loadMember(s, userId));
    await next();
  });
