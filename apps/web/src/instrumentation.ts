import type { Instrumentation } from "next";

/** Keeps only the page path, short and in the shape the API accepts. */
export const crashPath = (path: string) =>
  (path.split(/[?#]/)[0] ?? "/").replace(/[^\w\-/.]/g, "").slice(0, 200) || "/";

/**
 * A page that broke while loading on the server is written to the staff activity log, with the same reference the
 * member sees on the error page. It's sent as that member, using their own session, so nobody else can write to the log.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  const cookie = [request.headers.cookie].flat().join("; ");
  const session = cookie.match(/(?:^|;\s*)__session(?:_\w+)?=([^;]+)/)?.[1];
  const api = process.env.NEXT_PUBLIC_API_URL;
  if (!session || !api) return;
  const digest = typeof err === "object" && err && "digest" in err ? String(err.digest) : undefined;
  await fetch(`${api}/v1/me/crashes`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      where: "server",
      path: crashPath(request.path),
      message: (err instanceof Error ? err.message : String(err)).slice(0, 300),
      reference: digest?.replace(/[^\w-]/g, "").slice(0, 64) || undefined,
    }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
};
