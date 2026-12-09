"use client";

import { Button } from "@paysplit/ui";
import Link from "next/link";
import { useState } from "react";
import { focus } from "./shared";

export function MobileActionSuccess({ title, description }: { title: string; description: string }) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 md:hidden">
      <section
        aria-label={title}
        className="pointer-events-auto mx-auto grid max-w-md gap-4 rounded-t-[32px] border border-border bg-surface p-5 text-center shadow-2xl"
      >
        <div role="status">
          <h2 className="text-xl font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-gray-700">{description}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 pb-[env(safe-area-inset-bottom)]">
          <Button type="button" size="sm" variant="outline" onClick={() => setVisible(false)}>
            Close
          </Button>
          <Link
            href="/dashboard"
            className={`grid min-h-12 place-items-center rounded-sm bg-primary-500 text-sm font-semibold text-on-primary ${focus}`}
          >
            Go Home
          </Link>
        </div>
      </section>
    </div>
  );
}
