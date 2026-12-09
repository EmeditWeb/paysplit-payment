import { z } from "zod";
import { onboardingStages } from "./onboarding.js";
import { roles } from "./roles.js";

/** Profile photos are resized to a square and re-encoded as WebP before they are stored. */
export const avatarLimits = {
  maxUploadBytes: 4 * 1024 * 1024,
  size: 512,
  contentTypes: ["image/jpeg", "image/png", "image/webp", "image/avif"],
} as const;

export const Avatar = z.object({
  url: z.url(),
  contentType: z.literal("image/webp"),
  /** Size as stored, after compression. */
  bytes: z.number().int().nonnegative(),
  /** Size of the file the member uploaded. */
  originalBytes: z.number().int().nonnegative(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  createdAt: z.iso.datetime(),
});
export type Avatar = z.infer<typeof Avatar>;

/** The signed-in member. `id` is the Clerk user id until the users table arrives. */
export const Me = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  role: z.enum(roles),
  onboarding: z.enum(onboardingStages),
  avatar: Avatar.nullable(),
});
export type Me = z.infer<typeof Me>;

// Only https URLs from a Vercel Blob public store count; anything else in metadata is ignored.
const blobUrl = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//;

/** The current photo URL, which the API mirrors into Clerk public metadata after an upload. */
export function avatarUrlFrom(metadata: unknown): string | null {
  const url = (metadata as { avatarUrl?: unknown } | null | undefined)?.avatarUrl;
  return typeof url === "string" && blobUrl.test(url) ? url : null;
}
