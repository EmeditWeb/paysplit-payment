import { z } from "zod";

/** Asked before money leaves a salary account or wallet: sending to a member, Run Now, and moving money from a wallet. */
export const paymentPinHeader = "X-Payment-Pin";

const easy = new Set([
  "0123",
  "1234",
  "2345",
  "3456",
  "4567",
  "5678",
  "6789",
  "9876",
  "8765",
  "7654",
  "6543",
  "5432",
  "4321",
  "3210",
]);

export const PaymentPinInput = z.object({
  pin: z
    .string()
    .regex(/^\d{4}$/, "Enter 4 digits.")
    .refine((pin) => !/^(\d)\1{3}$/.test(pin) && !easy.has(pin), "Pick a PIN that's harder to guess."),
});
export type PaymentPinInput = z.infer<typeof PaymentPinInput>;

export const PaymentPinState = z.object({
  set: z.boolean(),
  /** After 5 wrong PINs, money can't move until this time. */
  lockedUntil: z.string().datetime().nullable(),
});
export type PaymentPinState = z.infer<typeof PaymentPinState>;
