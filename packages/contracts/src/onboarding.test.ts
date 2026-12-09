import { describe, expect, it } from "vitest";
import { canTransact, onboardingFrom, tierFor } from "./onboarding.js";

describe("onboarding", () => {
  it("treats missing, unknown or malformed metadata as KYC due", () => {
    for (const metadata of [undefined, null, {}, { onboarding: "done" }, { onboarding: true }, "verified"]) {
      expect(onboardingFrom(metadata)).toBe("kyc");
    }
  });

  it("reads a known stage", () => {
    expect(onboardingFrom({ onboarding: "setup" })).toBe("setup");
    expect(onboardingFrom({ onboarding: "verified", role: "customer" })).toBe("verified");
  });

  it("only lets fully onboarded members transact", () => {
    expect(canTransact("kyc")).toBe(false);
    expect(canTransact("setup")).toBe(false);
    expect(canTransact("verified")).toBe(true);
  });

  it("shows Tier 1 until KYC passes, then Tier 2", () => {
    expect(tierFor("kyc")).toBe("Tier 1");
    expect(tierFor("setup")).toBe("Tier 1");
    expect(tierFor("verified")).toBe("Tier 2");
  });
});
