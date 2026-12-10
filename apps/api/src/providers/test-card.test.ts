import { describe, expect, it } from "vitest";
import { createTestCards, testCardNumbers } from "./test-card.js";

const luhn = (n: string) =>
  [...n].reverse().reduce((sum, d, i) => {
    const v = Number(d) * (i % 2 ? 2 : 1);
    return sum + (v > 9 ? v - 9 : v);
  }, 0) %
    10 ===
  0;

describe("test cards", () => {
  const cards = createTestCards(() => new Date("2026-12-10T00:00:00Z"));
  const input = { customerReference: "user_1", cardholderName: "Ada Okafor" };

  it("only uses published Mastercard test numbers", async () => {
    for (const n of testCardNumbers) expect(n).toMatch(/^(5[1-5]|222[1-9])\d+$/);
    expect(testCardNumbers.every((n) => n.length === 16 && luhn(n))).toBe(true);
    for (let i = 0; i < 40; i++) {
      const card = await cards.issueCard({ ...input, customerReference: `user_${i}` });
      const number = await cards.revealNumber(card.providerReference);
      expect(testCardNumbers).toContain(number);
      expect(number.endsWith(card.last4)).toBe(true);
    }
  });

  it("gives a member the same card every time, valid for four years", async () => {
    const card = await cards.issueCard(input);
    expect(card).toMatchObject({ brand: "mastercard", expiryMonth: 12, expiryYear: 2030 });
    expect(await cards.issueCard(input)).toEqual(card);
  });
});
