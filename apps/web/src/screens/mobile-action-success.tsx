"use client";

import { Button } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useCompletionSound } from "./completion-sound";
import { focus } from "./shared";

export function MobileActionSuccess({ title, description }: { title: string; description: string }) {
  const [visible, setVisible] = useState(true);
  useCompletionSound(visible);
  if (!visible) return null;
  return (
    <div className="fixed inset-0 z-50 grid items-end bg-black/50 md:hidden">
      <section
        aria-label={title}
        className="paysplit-success-sheet mx-auto grid min-h-[340px] w-full max-w-md content-between gap-4 overflow-hidden rounded-t-[32px] bg-surface p-4 text-center shadow-2xl"
      >
        <Image
          src="/app-design/onboarding-badge.svg"
          width={91}
          height={91}
          alt=""
          className="mx-auto mt-7"
          unoptimized
        />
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
