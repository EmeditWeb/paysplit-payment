import { describe, expect, it } from "vitest";
import { guideHighlight, guidePlacement } from "./guide-placement";

describe("product guide placement", () => {
  const card = { width: 320, height: 150 };
  const desktop = { width: 1280, height: 800 };
  const mobile = { width: 360, height: 650 };

  it("chooses a vertical side with room and keeps the mobile card inside the viewport", () => {
    const placement = guidePlacement({ left: 315, top: 570, width: 40, height: 44 }, card, mobile, true);
    expect(placement.side).toBe("above");
    expect(placement.left + card.width).toBeLessThan(mobile.width);
    expect(placement.arrow).toBeLessThan(card.width);
  });

  it("uses the side of a tall desktop target if it cannot fit above or below", () => {
    const placement = guidePlacement({ left: 40, top: 30, width: 420, height: 660 }, card, desktop, false);
    expect(placement.side).toBe("right");
    expect(placement.left).toBeGreaterThan(460);
  });

  it("clamps the card and spotlight when a target is larger than the available space", () => {
    const target = { left: -10, top: -20, width: 390, height: 700 };
    const highlight = guideHighlight(target, mobile);
    const placement = guidePlacement(highlight, card, mobile, true);
    expect(highlight).toEqual({ left: 0, top: 0, ...mobile });
    expect(placement.top).toBeGreaterThanOrEqual(8);
    expect(placement.top + card.height).toBeLessThan(mobile.height);
  });
});
