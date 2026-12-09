import Image from "next/image";
import Link from "next/link";

export function MobileWelcome() {
  return (
    <main className="relative grid min-h-dvh grid-rows-[1fr_auto] bg-primary-500 px-4 pt-6 text-white md:hidden">
      <div className="grid place-items-center">
        <h1 className="sr-only">PaySplit</h1>
        <Image src="/app-design/splash.svg" width={80} height={80} alt="" unoptimized />
      </div>
      <div className="mx-auto grid w-full max-w-[358px] gap-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <Link
          href="/sign-up"
          className="grid min-h-[50px] place-items-center rounded-sm bg-white px-3 font-semibold text-primary-850 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Get Started
        </Link>
        <Link
          href="/sign-in"
          className="grid min-h-[50px] place-items-center rounded-sm border border-white/70 px-3 font-semibold text-primary-850 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Log in
        </Link>
      </div>
    </main>
  );
}
