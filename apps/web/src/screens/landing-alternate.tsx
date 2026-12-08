import { Brand } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";

const cards = [
  { name: "Savings Wallet", suffix: "4219", color: "from-primary-800 to-primary-850" },
  { name: "Salary Account", suffix: "2345", color: "from-primary-400 to-primary-850" },
  { name: "Everyday Wallet", suffix: "6373", color: "from-gray-800 to-black" },
];
export function LandingAlternate() {
  return (
    <div className="min-h-dvh overflow-hidden bg-[radial-gradient(ellipse_at_bottom,#164668,black_65%)] text-white">
      <header className="mx-auto flex min-h-[102px] max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 md:px-[50px]">
        <Link href="/" className="inline-flex min-h-11 items-center" aria-label="PaySplit home">
          <Brand tone="light" />
        </Link>
        <nav className="flex items-center gap-4 text-sm sm:gap-10" aria-label="Marketing navigation">
          <Link className="inline-flex min-h-11 items-center" href="/">
            About PaySplit
          </Link>
          <Link className="inline-flex min-h-11 min-w-11 items-center justify-center" href="/sign-in">
            Login
          </Link>
        </nav>
        <Link
          href="/sign-up"
          className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-primary-500 px-4 text-sm"
        >
          Get Started <Image src="/landing/arrow-right.svg" alt="" width={16} height={16} />
        </Link>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 text-center">
        <h1 className="mx-auto max-w-[980px] pt-14 font-arimo text-4xl leading-tight md:pt-24 md:text-7xl xl:pt-32">
          Manage Your Finances Easier Than Ever
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm text-gray-150 sm:text-base">
          Create wallets, add beneficiaries and set rules that split your salary automatically.
        </p>
        <div className="mt-12 flex justify-center gap-4">
          <Link
            href="/sign-up"
            className="inline-flex min-h-14 items-center rounded-sm bg-primary-500 px-4 text-sm"
          >
            Get Started
          </Link>
          <Link href="/sign-in" className="inline-flex min-h-14 items-center rounded-sm px-4 text-sm">
            Login
          </Link>
        </div>
        <div aria-hidden="true" className="mx-auto mt-12 flex max-w-[1164px] justify-center pb-14">
          {cards.map((card, index) => (
            <div
              key={card.name}
              className={`relative aspect-[1.59] w-1/2 max-w-[564px] shrink-0 rounded-xl border border-white/25 bg-linear-to-br p-4 text-left shadow-xl sm:rounded-[20px] sm:p-8 ${card.color} ${index === 1 ? "z-10 -mx-[18%] -translate-y-4 md:-translate-y-10" : "translate-y-4"}`}
            >
              <p className="text-xs font-medium sm:text-xl">PaySplit</p>
              <p className="mt-3 text-[10px] sm:mt-12 sm:text-sm">•••• •••• •••• {card.suffix}</p>
              <p className="text-[10px] sm:text-sm">{card.name}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
