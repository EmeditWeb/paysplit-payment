"use client";

import { useAuth } from "@clerk/nextjs";
import { Button, buttonClass, StatusPage } from "@paysplit/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { crashPath } from "@/instrumentation";

const retryKey = (path: string) => `paysplit:retried:${path}`;
const retryWindow = 30_000;

/** True the first time a page breaks: it gets one quiet retry before the member sees this screen. */
function shouldRetry(path: string) {
  try {
    const last = Number(sessionStorage.getItem(retryKey(path)) ?? 0);
    if (Date.now() - last < retryWindow) return false;
    sessionStorage.setItem(retryKey(path), String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

// Catches errors thrown while showing a page. The layout stays mounted.
export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const path = usePathname();
  const { getToken, isSignedIn } = useAuth();
  const [retrying, setRetrying] = useState(true);

  useEffect(() => {
    // A loading error (it has a digest) was already reported by the server, with the real message.
    if (!error.digest && isSignedIn)
      void getToken().then((token) =>
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/me/crashes`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            where: "browser",
            path: crashPath(path),
            message: error.message.slice(0, 300),
          }),
        }).catch(() => undefined),
      );
    if (shouldRetry(path)) retry();
    else setRetrying(false);
  }, [error, path, retry, getToken, isSignedIn]);

  if (retrying) return <p className="p-8 text-center text-sm text-gray-700">Loading…</p>;
  return (
    <StatusPage
      code="Error"
      title="Something went wrong on this page"
      message="Nothing was sent or changed. Try again, and if it keeps happening, contact support with the reference below."
      reference={error.digest}
      actions={
        <>
          <Button onClick={retry}>Try again</Button>
          <Link href="/" className={buttonClass({ variant: "outline" })}>
            Go to the home page
          </Link>
        </>
      }
    />
  );
}
