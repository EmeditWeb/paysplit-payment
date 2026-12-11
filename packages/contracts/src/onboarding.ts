/**
 * Where a member is in onboarding. Stored in Clerk public metadata ({ "onboarding": "verified" }),
 * which only our backend or the Clerk dashboard can write. Members can set up their split before or after KYC;
 * both must be done for "verified".
 */
export const onboardingStages = ["kyc", "setup", "verified"] as const;
export type OnboardingStage = (typeof onboardingStages)[number];

/** Anything missing or unknown means KYC is still due, so a bad value never unlocks money actions. */
export function onboardingFrom(metadata: unknown): OnboardingStage {
  const value = (metadata as { onboarding?: unknown } | null | undefined)?.onboarding;
  return onboardingStages.includes(value as OnboardingStage) ? (value as OnboardingStage) : "kyc";
}

/** Moving money and exports open only once onboarding is complete. */
export const canTransact = (stage: OnboardingStage) => stage === "verified";

/**
 * Verification tier shown to the member, following the CBN tiered KYC idea: Tier 1 once the account exists
 * (verified email), Tier 2 once BVN or NIN and liveness pass. Tier 3 (address proof) arrives with M2 KYC.
 */
export const tierFor = (stage: OnboardingStage) => (stage === "verified" ? "Tier 2" : "Tier 1");
