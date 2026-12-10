import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  AccountId,
  AppError,
  Avatar,
  avatarLimits,
  ErrorBody,
  Me,
  MemberSummary,
  NotificationPreferences,
  NotificationPreferencesPatch,
  notificationPreferencesFrom,
  onboardingFrom,
  roleFrom,
  UsernameInput,
  UsernameSuggestions,
} from "@paysplit/contracts";
import type { FileRecord } from "@paysplit/db";
import { bodyLimit } from "hono/body-limit";
import { validationHook } from "../errors.js";
import { compressAvatar } from "../images.js";
import type { Services } from "../services.js";
import { usernameIdeas } from "../usernames.js";
import { requirePermission, requireSession, type SessionEnv } from "./session.js";

type MeEnv = SessionEnv;

const errors = (codes: Record<number, string>) =>
  Object.fromEntries(
    Object.entries(codes).map(([status, description]) => [
      status,
      { description, content: { "application/json": { schema: ErrorBody } } },
    ]),
  );
const security = [{ bearer: [] }];

const getMe = createRoute({
  method: "get",
  path: "/me",
  tags: ["Me"],
  summary: "The signed-in member",
  security,
  responses: {
    200: { description: "The member", content: { "application/json": { schema: Me } } },
    ...errors({ 401: "Missing or invalid session token", 503: "Accounts are not configured" }),
  },
});

const putUsername = createRoute({
  method: "put",
  path: "/me/username",
  tags: ["Me"],
  summary: "Choose or change the username",
  description: "3 to 20 letters, numbers or underscores, starting with a letter. Saved in lowercase.",
  security,
  request: { body: { required: true, content: { "application/json": { schema: UsernameInput } } } },
  responses: {
    200: { description: "Saved", content: { "application/json": { schema: UsernameInput } } },
    ...errors({
      400: "Not a usable username",
      401: "Missing or invalid session token",
      409: "Someone else has that username",
    }),
  },
});

const patchPreferences = createRoute({
  method: "patch",
  path: "/me/notification-preferences",
  tags: ["Me"],
  summary: "Choose which notifications to get",
  description: "Send only the switches to change. A failed transfer is always shown.",
  security,
  request: {
    body: { required: true, content: { "application/json": { schema: NotificationPreferencesPatch } } },
  },
  responses: {
    200: {
      description: "Every switch",
      content: { "application/json": { schema: NotificationPreferences } },
    },
    ...errors({ 400: "Unknown switch", 401: "Missing or invalid session token" }),
  },
});

const getUsernameSuggestions = createRoute({
  method: "get",
  path: "/me/username-suggestions",
  tags: ["Me"],
  summary: "Up to 4 free usernames based on the member's name",
  security,
  responses: {
    200: { description: "Suggestions", content: { "application/json": { schema: UsernameSuggestions } } },
    ...errors({ 401: "Missing or invalid session token" }),
  },
});

const findMember = createRoute({
  method: "get",
  path: "/members/{accountId}",
  tags: ["Members"],
  summary: "Look a member up by their 9-digit account ID (staff only)",
  security,
  request: { params: z.object({ accountId: AccountId }) },
  responses: {
    200: { description: "The member", content: { "application/json": { schema: MemberSummary } } },
    ...errors({
      400: "Not an account ID",
      401: "Missing or invalid session token",
      403: "Not a member of staff",
      404: "No such account",
    }),
  },
});

const putAvatar = createRoute({
  method: "put",
  path: "/me/avatar",
  tags: ["Me"],
  summary: "Replace the profile photo",
  description: `Send one image as multipart field \`file\` (JPEG, PNG, WebP or AVIF, at most ${avatarLimits.maxUploadBytes / 1024 / 1024} MB). It is resized to ${avatarLimits.size}x${avatarLimits.size}, re-encoded as WebP, stripped of metadata and stored with a one-year cache lifetime.`,
  security,
  request: {
    body: {
      required: true,
      content: {
        "multipart/form-data": {
          schema: z.object({ file: z.any().openapi({ type: "string", format: "binary" }) }),
        },
      },
    },
  },
  responses: {
    200: { description: "The stored photo", content: { "application/json": { schema: Avatar } } },
    ...errors({
      400: "No file in the request",
      401: "Missing or invalid session token",
      413: "The file is too large",
      415: "Not a supported image",
    }),
  },
});

const deleteAvatar = createRoute({
  method: "delete",
  path: "/me/avatar",
  tags: ["Me"],
  summary: "Remove the profile photo",
  security,
  responses: {
    204: { description: "Removed (or there was none)" },
    ...errors({ 401: "Missing or invalid session token" }),
  },
});

const toAvatar = (row: FileRecord): Avatar => ({
  url: row.url,
  contentType: "image/webp",
  bytes: row.bytes,
  originalBytes: row.originalBytes,
  width: row.width,
  height: row.height,
  createdAt: row.createdAt.toISOString(),
});

export function meRoutes(services: Services | undefined) {
  const session = requireSession(services);

  const app = new OpenAPIHono<MeEnv>({ defaultHook: validationHook });
  app.use("/members/*", requirePermission(services, "users:read"));
  app.use("/me", session);
  app.use("/me/*", session);
  // Photos need more room than the API-wide 100 KB limit; anything bigger than this never reaches sharp.
  app.use(
    "/me/avatar",
    bodyLimit({
      maxSize: avatarLimits.maxUploadBytes + 64 * 1024,
      onError: () => {
        throw new AppError("PAYLOAD_TOO_LARGE");
      },
    }),
  );

  return app
    .openapi(getMe, async (c) => {
      // requireSession guarantees services exist.
      const s = services as Services;
      const userId = c.get("userId");
      const [member, avatar] = await Promise.all([s.getMember(userId), s.avatars.find(userId)]);
      if (!member) throw new AppError("UNAUTHENTICATED");
      const { accountId, username, notificationPreferences } = await s.accounts.ensure(member);
      return c.json(
        {
          id: member.id,
          accountId,
          username,
          firstName: member.firstName,
          lastName: member.lastName,
          email: member.email,
          role: roleFrom(member.publicMetadata),
          onboarding: onboardingFrom(member.publicMetadata),
          avatar: avatar ? toAvatar(avatar) : null,
          notifications: notificationPreferencesFrom(notificationPreferences),
        },
        200,
      );
    })
    .openapi(putUsername, async (c) => {
      const s = services as Services;
      const { username } = c.req.valid("json");
      const member = await s.getMember(c.get("userId"));
      if (!member) throw new AppError("UNAUTHENTICATED");
      await s.accounts.ensure(member);
      if (!(await s.accounts.setUsername(member.id, username))) {
        const message = "That username is taken. Try another.";
        throw new AppError("CONFLICT", { message, details: [{ field: "username", message }] });
      }
      return c.json({ username }, 200);
    })
    .openapi(patchPreferences, async (c) => {
      const s = services as Services;
      const member = await s.getMember(c.get("userId"));
      if (!member) throw new AppError("UNAUTHENTICATED");
      await s.accounts.ensure(member);
      const saved = await s.accounts.setNotificationPreferences(member.id, c.req.valid("json"));
      return c.json(notificationPreferencesFrom(saved), 200);
    })
    .openapi(getUsernameSuggestions, async (c) => {
      const s = services as Services;
      const member = await s.getMember(c.get("userId"));
      if (!member) throw new AppError("UNAUTHENTICATED");
      const ideas = usernameIdeas(member.firstName, member.lastName);
      const taken = await s.accounts.takenUsernames(ideas);
      return c.json({ data: ideas.filter((idea) => !taken.includes(idea)).slice(0, 4) }, 200);
    })
    .openapi(findMember, async (c) => {
      const row = await (services as Services).accounts.findByAccountId(c.req.valid("param").accountId);
      if (!row) throw new AppError("NOT_FOUND");
      const { id, accountId, username, firstName, lastName, email, kycStatus } = row;
      return c.json(
        {
          id,
          accountId,
          username,
          firstName,
          lastName,
          email,
          kycStatus,
          createdAt: row.createdAt.toISOString(),
        },
        200,
      );
    })
    .openapi(putAvatar, async (c) => {
      const s = services as Services;
      const userId = c.get("userId");
      const form = await c.req.parseBody().catch(() => {
        throw new AppError("MALFORMED_REQUEST");
      });
      const file = form.file;
      if (!(file instanceof File)) {
        throw new AppError("VALIDATION_FAILED", {
          details: [{ field: "file", message: "Choose an image." }],
        });
      }
      if (file.size > avatarLimits.maxUploadBytes) throw new AppError("PAYLOAD_TOO_LARGE");
      if (!(avatarLimits.contentTypes as readonly string[]).includes(file.type)) {
        throw new AppError("UNSUPPORTED_MEDIA_TYPE");
      }
      const original = Buffer.from(await file.arrayBuffer());
      const image = await compressAvatar(original);
      const previous = await s.avatars.find(userId);
      const pathname = `avatars/${userId}/${image.sha256.slice(0, 24)}.webp`;
      const { url } = await s.storage.put(pathname, image.data, "image/webp");
      const saved = await s.avatars.save({
        ownerId: userId,
        url,
        pathname,
        contentType: "image/webp",
        originalBytes: original.length,
        bytes: image.bytes,
        width: image.width,
        height: image.height,
        sha256: image.sha256,
      });
      await s.setAvatarUrl(userId, url);
      if (previous && previous.url !== url) {
        // The old file is unreachable now; a failed cleanup only costs storage, so it never fails the request.
        await s.storage.remove(previous.url).catch((err: unknown) => {
          c.get("logger").warn({ err, requestId: c.get("requestId") }, "avatar: old file cleanup failed");
        });
      }
      return c.json(toAvatar(saved), 200);
    })
    .openapi(deleteAvatar, async (c) => {
      const s = services as Services;
      const userId = c.get("userId");
      const previous = await s.avatars.find(userId);
      if (previous) {
        await s.avatars.remove(userId);
        await s.setAvatarUrl(userId, null);
        await s.storage.remove(previous.url).catch((err: unknown) => {
          c.get("logger").warn({ err, requestId: c.get("requestId") }, "avatar: file cleanup failed");
        });
      }
      return c.body(null, 204);
    });
}
