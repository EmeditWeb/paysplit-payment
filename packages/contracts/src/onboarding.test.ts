import { describe, expect, it } from "vitest";
import { canTransact, onboardingFrom } from "./onboarding.js";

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
});
