"use client";

import { Button, StatusPage } from "@paysplit/ui";
import "./globals.css";

// Last line of defence: replaces the whole document if the root layout itself fails.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en-NG">
      <body className="font-sans antialiased">
        <StatusPage
          code="Error"
          title="PaySplit Admin couldn't load"
          message="Nothing was sent or changed. Please try again in a moment."
          reference={error.digest}
          actions={<Button onClick={reset}>Try again</Button>}
        />
      </body>
    </html>
  );
}
