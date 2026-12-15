import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  AccountId,
  AppError,
  Avatar,
  avatarLimits,
  CrashReportInput,
  ErrorBody,
  GuideParam,
  Me,
  NotificationPreferences,
  NotificationPreferencesPatch,
  notificationPreferencesFrom,
  onboardingFrom,
  PageVisitInput,
  roleFrom,
  UsernameInput,
  UsernameSuggestions,
} from "@paysplit/contracts";
import type { FileRecord } from "@paysplit/db";
import { bodyLimit } from "hono/body-limit";
import { logActivity } from "../activity.js";
import { validationHook } from "../errors.js";
import { compressAvatar } from "../images.js";
import type { Services } from "../services.js";
import { usernameChangeableAt, usernameIdeas } from "../usernames.js";
import { requireSession, type SessionEnv } from "./session.js";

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
  description:
    "3 to 20 letters, numbers or underscores, starting with a letter. Saved in lowercase. The first choice is free; after a change, the next one has to wait 6 months, checked on the server's clock.",
  security,
  request: { body: { required: true, content: { "application/json": { schema: UsernameInput } } } },
  responses: {
    200: { description: "Saved", content: { "application/json": { schema: UsernameInput } } },
    ...errors({
      400: "Not a usable username",
      401: "Missing or invalid session token",
      409: "Someone else has that username, or it was changed less than 6 months ago",
    }),
  },
});

const putGuide = createRoute({
  method: "put",
  path: "/me/guides/{guide}",
  tags: ["Me"],
  summary: "Mark a first-visit guide as seen",
  description: "Saved on the account, so it doesn't show again after a reload or on another device.",
  security,
  request: { params: GuideParam },
  responses: {
    204: { description: "Saved" },
    ...errors({ 400: "Not a guide", 401: "Missing or invalid session token" }),
  },
});

const postVisit = createRoute({
  method: "post",
  path: "/me/page-visits",
  tags: ["Me"],
  summary: "Note a page visit in the activity log",
  description:
    "Only a page from the fixed list, only for the signed-in member, and at most 120 an hour. Written by the server; the browser can't write to the log.",
  security,
  request: { body: { required: true, content: { "application/json": { schema: PageVisitInput } } } },
  responses: {
    204: { description: "Noted" },
    ...errors({ 400: "Not a page", 401: "Missing or invalid session token", 429: "Too many" }),
  },
});

const postCrash = createRoute({
  method: "post",
  path: "/me/crashes",
  tags: ["Me"],
  summary: "Report a web page that broke",
  description:
    "The web app sends this when a page shows its error screen, so the activity log says what broke. Signed-in people only, at most 20 an hour, written by the server as plain text.",
  security,
  request: { body: { required: true, content: { "application/json": { schema: CrashReportInput } } } },
  responses: {
    204: { description: "Noted" },
    ...errors({ 400: "Not a crash report", 401: "Missing or invalid session token", 429: "Too many" }),
  },
});

const deleteGuides = createRoute({
  method: "delete",
  path: "/me/guides",
  tags: ["Me"],
  summary: "Show every first-visit guide again",
  security,
  responses: { 204: { description: "Cleared" }, ...errors({ 401: "Missing or invalid session token" }) },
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
      const { accountId, username, usernameChangedAt, notificationPreferences, guidesSeen } =
        await s.accounts.ensure(member);
      const changeableAt = usernameChangeableAt(usernameChangedAt);
      return c.json(
        {
          id: member.id,
          accountId,
          username,
          guidesSeen,
          usernameChangeableAt: changeableAt && changeableAt > new Date() ? changeableAt.toISOString() : null,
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
      const result = await s.accounts.setUsername(member.id, username);
      if (result !== "saved") {
        const message =
          result === "taken"
            ? "That username is taken. Try another."
            : `You can change your username once every 6 months. You can change it again on ${result.lockedUntil.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" })}.`;
        throw new AppError("CONFLICT", { message, details: [{ field: "username", message }] });
      }
      return c.json({ username }, 200);
    })
    .openapi(putGuide, async (c) => {
      const s = services as Services;
      const member = await s.getMember(c.get("userId"));
      if (!member) throw new AppError("UNAUTHENTICATED");
      await s.accounts.ensure(member);
      await s.accounts.markGuide(member.id, c.req.valid("param").guide);
      return c.body(null, 204);
    })
    .openapi(postVisit, async (c) => {
      const s = services as Services;
      const userId = c.get("userId");
      // Members only: a staff member looking around the member app isn't a member's visit.
      if (await s.accounts.exists(userId))
        logActivity(s, {
          category: "navigation",
          action: "page_visit",
          memberId: userId,
          detail: `Opened ${c.req.valid("json").page.replace("-", " ")}`,
        });
      return c.body(null, 204);
    })
    .openapi(postCrash, async (c) => {
      const s = services as Services;
      const userId = c.get("userId");
      const { where, path, message, reference } = c.req.valid("json");
      // Control characters are dropped so the text can't fake extra lines in the log.
      const text = [...message]
        .map((ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? " " : ch))
        .join("");
      logActivity(s, {
        category: "system",
        level: "error",
        action: "server_error",
        actorId: userId,
        memberId: (await s.accounts.exists(userId)) ? userId : null,
        detail: `Page ${path} broke (${where === "server" ? "while loading" : "in the browser"}): ${text || "no message"}${reference ? `. Reference ${reference}` : ""}`,
      });
      return c.body(null, 204);
    })
    .openapi(deleteGuides, async (c) => {
      await (services as Services).accounts.markGuide(c.get("userId"), null);
      return c.body(null, 204);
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
