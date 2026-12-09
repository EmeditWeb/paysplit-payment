import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { AppError, Avatar, avatarLimits, ErrorBody, Me, onboardingFrom, roleFrom } from "@paysplit/contracts";
import type { FileRecord } from "@paysplit/db";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../app.js";
import { compressAvatar } from "../images.js";
import type { Services } from "../services.js";

type MeEnv = AppEnv & { Variables: AppEnv["Variables"] & { userId: string } };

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
  const requireSession = createMiddleware<MeEnv>(async (c, next) => {
    if (!services) throw new AppError("SERVICE_UNAVAILABLE");
    const token = c.req.header("Authorization")?.match(/^Bearer (.+)$/)?.[1];
    const userId = token ? await services.verifySession(token) : null;
    if (!userId) throw new AppError("UNAUTHENTICATED");
    c.set("userId", userId);
    await next();
  });

  const app = new OpenAPIHono<MeEnv>();
  app.use("/me", requireSession);
  app.use("/me/*", requireSession);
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
      return c.json(
        {
          id: member.id,
          firstName: member.firstName,
          lastName: member.lastName,
          email: member.email,
          role: roleFrom(member.publicMetadata),
          onboarding: onboardingFrom(member.publicMetadata),
          avatar: avatar ? toAvatar(avatar) : null,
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
