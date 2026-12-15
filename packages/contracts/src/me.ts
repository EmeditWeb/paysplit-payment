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

/** The 9-digit number members see and quote. It stands for the longer Clerk user id. */
export const AccountId = z.string().regex(/^[1-9]\d{8}$/, "An account ID has 9 digits.");

const reservedNames = [
  "admin",
  "administrator",
  "help",
  "official",
  "paysplit",
  "root",
  "security",
  "support",
];

export const UsernameInput = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]{2,19}$/, "Use 3 to 20 letters, numbers or underscores, starting with a letter.")
    .refine((name) => !reservedNames.includes(name), "That username isn't available."),
});

const notificationSwitches = {
  /** Salary and split updates. A failed transfer is always shown, whatever this says. */
  salary: z.boolean(),
  security: z.boolean(),
  email: z.boolean(),
  push: z.boolean(),
  sms: z.boolean(),
};
export const NotificationPreferences = z.object(notificationSwitches);
export type NotificationPreferences = z.infer<typeof NotificationPreferences>;
/** Only the switches being changed. */
export const NotificationPreferencesPatch = z.strictObject(notificationSwitches).partial();
export type NotificationPreferencesPatch = z.infer<typeof NotificationPreferencesPatch>;

/** What is stored, with defaults for anything the member never touched. */
export function notificationPreferencesFrom(stored: unknown): NotificationPreferences {
  const defaults = { salary: true, security: true, email: false, push: true, sms: false };
  const saved = NotificationPreferences.partial().safeParse(stored);
  return { ...defaults, ...(saved.success ? saved.data : {}) };
}

/** Usernames nobody has, built from the member's name. */
export const UsernameSuggestions = z.object({ data: z.array(z.string()) });

/** The signed-in member. `id` is the Clerk user id. */
export const Me = z.object({
  id: z.string(),
  accountId: AccountId,
  username: z.string().nullable(),
  /** First-visit guides already finished or skipped. */
  guidesSeen: z.array(z.string()),
  /** Set while a changed username has to wait: usernames can be changed once every 6 months. */
  usernameChangeableAt: z.string().datetime().nullable(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  role: z.enum(roles),
  onboarding: z.enum(onboardingStages),
  avatar: Avatar.nullable(),
  notifications: NotificationPreferences,
});
export type Me = z.infer<typeof Me>;

// Only https URLs from a Vercel Blob public store count; anything else in metadata is ignored.
const blobUrl = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//;

/** The current photo URL, which the API mirrors into Clerk public metadata after an upload. */
export function avatarUrlFrom(metadata: unknown): string | null {
  const url = (metadata as { avatarUrl?: unknown } | null | undefined)?.avatarUrl;
  return typeof url === "string" && blobUrl.test(url) ? url : null;
}

/** The pages with a first-visit guide. */
export const guideNames = [
  "dashboard",
  "profile",
  "split-rules",
  "destinations",
  "transactions",
  "analytics",
  "security",
  "notifications",
  "devices",
  "salary",
] as const;
export const GuideParam = z.object({ guide: z.enum(guideNames) });

/** The member pages whose visits go in the activity log. */
export const visitPages = [
  "dashboard",
  "split-rules",
  "destinations",
  "transactions",
  "analytics",
  "settings",
  "kyc",
  "setup",
] as const;
export const PageVisitInput = z.object({ page: z.enum(visitPages) });

/** A page in the web app that broke, so staff can see what went wrong. Plain text only, kept short. */
export const CrashReportInput = z.object({
  where: z.enum(["browser", "server"]),
  path: z
    .string()
    .trim()
    .max(200)
    .regex(/^\/[\w\-/.]*$/, "A page path"),
  message: z.string().trim().max(300),
  reference: z
    .string()
    .trim()
    .max(64)
    .regex(/^[\w-]*$/)
    .optional(),
});
