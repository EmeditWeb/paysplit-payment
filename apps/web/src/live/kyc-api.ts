import type { KycState } from "@paysplit/contracts";
import { call, json } from "./api";

export type LivenessChallenge = { prompts: { key: string; text: string }[]; expiresAt: string };

export const kycApi = {
  state: (token: string | null) => call<KycState>(token, "/v1/kyc"),
  profile: (token: string | null, input: { country: string; phoneNumber: string }) =>
    call<KycState>(token, "/v1/kyc/profile", json("PUT", input)),
  identity: (token: string | null, input: { method: "bvn" | "nin"; number: string }) =>
    call<KycState>(token, "/v1/kyc/identity", json("POST", input)),
  challenge: (token: string | null) =>
    call<LivenessChallenge>(token, "/v1/kyc/liveness/challenge", { method: "POST" }),
  liveness: (token: string | null, frames: Blob[]) => {
    const form = new FormData();
    for (const [i, f] of frames.entries()) form.append("frame", f, `frame-${i}.jpg`);
    return call<KycState>(token, "/v1/kyc/liveness", { method: "POST", body: form });
  },
};
