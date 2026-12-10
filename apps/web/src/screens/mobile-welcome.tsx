"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export function MobileWelcome() {
  const router = useRouter();
  const logo = useRef<HTMLAnchorElement>(null);
  useEffect(() => logo.current?.classList.add("paysplit-splash-logo"), []);
  return (
    <main className="paysplit-splash relative grid min-h-dvh place-items-center text-white md:hidden">
      <h1 className="sr-only">PaySplit</h1>
      <Link
        ref={logo}
        href="/sign-in"
        replace
        aria-label="Continue to PaySplit login"
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && event.animationName === "paysplit-splash-enter") {
            router.replace("/sign-in");
          }
        }}
        className="grid size-20 place-items-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      >
        <Image src="/app-design/splash.svg" width={80} height={80} alt="" unoptimized />
      </Link>
      <div className="absolute inset-x-4 bottom-[max(2.25rem,env(safe-area-inset-bottom))] grid justify-items-center gap-[18px] text-center">
        <p className="text-sm font-medium tracking-tight sm:text-base">
          Split your salary automatically with PaySplit.
        </p>
        <div className="paysplit-splash-loader flex gap-2" role="status" aria-label="Loading PaySplit">
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </div>
      </div>
    </main>
  );
}
