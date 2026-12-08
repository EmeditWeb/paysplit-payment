"use client";

import { Button, buttonClass, StatusPage } from "@paysplit/ui";
import Link from "next/link";

// Catches errors thrown while rendering a page. The layout stays mounted.
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <StatusPage
      code="Error"
      title="Something went wrong on this page"
      message="Nothing was sent or changed. Try again, and if it keeps happening, contact support with the reference below."
      reference={error.digest}
      actions={
        <>
          <Button onClick={reset}>Try again</Button>
          <Link href="/" className={buttonClass({ variant: "outline" })}>
            Go to the admin home
          </Link>
        </>
      }
    />
  );
}
