/** Public address, not a secret. Set NEXT_PUBLIC_API_URL to use another API, as local development does. */
export const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "https://paysplit-api.vercel.app";

/** Calls the API from the browser. Throws an Error whose message is safe to show. */
export async function call<T>(token: string | null, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${apiUrl}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  }).catch(() => null);
  if (!res) throw new Error("We couldn't reach PaySplit. Check your connection and try again.");
  const answer = await res.json().catch(() => null);
  if (!res.ok)
    throw new Error(
      answer?.error?.details?.[0]?.message ??
        answer?.error?.message ??
        "Something went wrong. Please try again.",
    );
  return answer as T;
}
