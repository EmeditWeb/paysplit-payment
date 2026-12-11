const api = process.env.NEXT_PUBLIC_API_URL;

/** An API refusal. The message is safe to show; `fields` says which inputs it is about, by top-level name. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly fields: Record<string, string> = {},
    readonly code?: string,
  ) {
    super(message);
  }
}

async function request(token: string | null, path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${api}${path}`, { ...init, headers }).catch(() => null);
  if (!res) throw new Error("We couldn't reach PaySplit. Check your connection and try again.");
  if (res.ok) return res;
  const body = await res.json().catch(() => null);
  // Two-factor was turned on from another device while this page was open.
  if (body?.error?.code === "TWO_FACTOR_REQUIRED") window.location.assign("/two-factor");
  const details: { field: string; message: string }[] = body?.error?.details ?? [];
  throw new ApiError(
    details[0]?.message ?? body?.error?.message ?? "Something went wrong. Please try again.",
    Object.fromEntries(details.map((d) => [d.field.split(".")[0], d.message])),
    body?.error?.code,
  );
}

/** Calls the API from the browser. Throws an Error whose message is safe to show the member. */
export async function call<T>(token: string | null, path: string, init: RequestInit = {}): Promise<T> {
  const res = await request(token, path, init);
  return (await res.json().catch(() => null)) as T;
}

/** Hands a file to the member's browser to save. */
export function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers only start reading the file after this click has finished.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Saves a file the API makes, which a plain link can't do because the request needs the member's token. */
export async function download(token: string | null, path: string, name: string) {
  saveFile(await (await request(token, path, {})).blob(), name);
}

/** A JSON request body. */
export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
