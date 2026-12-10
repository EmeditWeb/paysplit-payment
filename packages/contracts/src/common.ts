import { z } from "zod";

/** Money is always integer minor units (kobo) plus an explicit currency. Never a float. */
export const Money = z.object({
  amountMinor: z.number().int().safe(),
  currency: z.literal("NGN"),
});
export type Money = z.infer<typeof Money>;

/** Every list endpoint returns this shape and pages with an opaque cursor. */
export const listOf = <T extends z.ZodType>(item: T) =>
  z.object({
    data: z.array(item),
    nextCursor: z.string().nullable(),
  });

export const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export const Health = z.object({
  status: z.literal("ok"),
  version: z.string(),
  time: z.iso.datetime(),
});

export const Readiness = z.object({
  status: z.enum(["ready", "not_ready"]),
  checks: z.record(z.string(), z.enum(["ok", "failing", "not_configured"])),
  /** Whether payouts have a usable fixed address. Does not decide readiness: the rest works without it. */
  payoutAddress: z.enum(["ok", "wrong", "not_configured"]),
});
