/**
 * Where a member is in onboarding. Stored in Clerk public metadata ({ "onboarding": "verified" }),
 * which only our backend or the Clerk dashboard can write. Members do KYC first, then set up their split.
 */
export const onboardingStages = ["kyc", "setup", "verified"] as const;
export type OnboardingStage = (typeof onboardingStages)[number];

/** Anything missing or unknown means KYC is still due, so a bad value never unlocks money actions. */
export function onboardingFrom(metadata: unknown): OnboardingStage {
  const value = (metadata as { onboarding?: unknown } | null | undefined)?.onboarding;
  return onboardingStages.includes(value as OnboardingStage) ? (value as OnboardingStage) : "kyc";
}

/** Exports, wallets, beneficiaries and split rules open only once onboarding is complete. */
export const canTransact = (stage: OnboardingStage) => stage === "verified";
