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
    <main className="grid min-h-dvh place-items-center bg-primary-500 md:hidden">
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
    </main>
  );
}
