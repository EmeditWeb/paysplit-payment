const api = process.env.NEXT_PUBLIC_API_URL;

/** An API refusal. The message is safe to show; `fields` says which inputs it is about, by top-level name. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Calls the API from the browser. Throws an Error whose message is safe to show the member. */
export async function call<T>(token: string | null, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${api}${path}`, { ...init, headers }).catch(() => null);
  if (!res) throw new Error("We couldn't reach PaySplit. Check your connection and try again.");
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const details: { field: string; message: string }[] = body?.error?.details ?? [];
    throw new ApiError(
      details[0]?.message ?? body?.error?.message ?? "Something went wrong. Please try again.",
      Object.fromEntries(details.map((d) => [d.field.split(".")[0], d.message])),
    );
  }
  return body as T;
}

/** A JSON request body. */
export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
