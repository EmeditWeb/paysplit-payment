import { createHash } from "node:crypto";
import type { CardProvider } from "@paysplit/domain";

/**
 * Mastercard test numbers published at https://docs.stripe.com/testing. They pass a card number check but belong to
 * nobody, so a PaySplit test card can never be confused with a real person's card.
 */
export const testCardNumbers = [
  "5555555555554444",
  "2223003122003222",
  "5200828282828210",
  "5105105105105100",
] as const;

const validYears = 4;

/** Issues cards that look and behave like a virtual Mastercard but can't pay for anything. */
export function createTestCards(now: () => Date = () => new Date()): CardProvider {
  // The reference alone decides the number, so nothing has to be stored to show it again.
  const numberFor = (reference: string) =>
    testCardNumbers[
      createHash("sha256").update(reference).digest().readUInt8(0) % testCardNumbers.length
    ] as string;
  return {
    name: "test",
    async issueCard({ customerReference }) {
      const providerReference = `test_card_${createHash("sha256").update(customerReference).digest("hex").slice(0, 16)}`;
      const issued = now();
      return {
        providerReference,
        brand: "mastercard",
        last4: numberFor(providerReference).slice(-4),
        expiryMonth: issued.getUTCMonth() + 1,
        expiryYear: issued.getUTCFullYear() + validYears,
      };
    },
    async revealNumber(providerReference) {
      return numberFor(providerReference);
    },
  };
}
