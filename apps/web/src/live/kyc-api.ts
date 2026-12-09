import type { KycState } from "@paysplit/contracts";

export type LivenessChallenge = { prompts: { key: string; text: string }[]; expiresAt: string };

const api = process.env.NEXT_PUBLIC_API_URL;

/** Calls the KYC API. Throws an Error whose message is safe to show the member. */
async function call<T>(token: string | null, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${api}${path}`, { ...init, headers }).catch(() => null);
  if (!res) throw new Error("We couldn't reach PaySplit. Check your connection and try again.");
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = body?.error?.details?.[0]?.message;
    throw new Error(detail ?? body?.error?.message ?? "Something went wrong. Please try again.");
  }
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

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
