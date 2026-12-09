import { Brand, ScrollReveal } from "@paysplit/ui";
import Link from "next/link";

const cards = [
  { name: "Savings Wallet", suffix: "4219", color: "from-primary-800 to-primary-850" },
  { name: "Salary Account", suffix: "2345", color: "from-primary-400 to-primary-850" },
  { name: "Everyday Wallet", suffix: "6373", color: "from-gray-800 to-black" },
];
export function LandingAlternate() {
  return (
    <div className="min-h-dvh overflow-hidden bg-[radial-gradient(ellipse_at_bottom,#164668,black_65%)] text-white">
      <header className="mx-auto grid min-h-[68px] max-w-[1440px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-4 lg:min-h-[102px] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] xl:px-[50px]">
        <Link href="/" className="inline-flex min-h-11 items-center" aria-label="PaySplit home">
          <Brand tone="light" label="PaySplit" prominent />
        </Link>
        <nav className="hidden items-center gap-4 text-sm lg:flex" aria-label="Marketing navigation">
          <Link className="inline-flex min-h-11 items-center" href="/about">
            About PaySplit
          </Link>
          <Link className="inline-flex min-h-11 min-w-11 items-center justify-center" href="/sign-in">
            Login
          </Link>
        </nav>
        <Link
          href="/sign-up"
          className="paysplit-cta inline-flex min-h-11 items-center justify-self-end rounded-sm bg-primary-500 px-3 text-xs sm:text-sm hover:bg-primary-600 sm:px-4"
        >
          Get Started
        </Link>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 text-center">
        <h1 className="paysplit-enter mx-auto max-w-[980px] pt-14 font-arimo text-4xl leading-tight md:pt-24 md:text-7xl xl:pt-32">
          Manage Your Finances Easier Than Ever
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm text-gray-150 sm:text-base">
          Create wallets, add beneficiaries and set rules that split your salary automatically.
        </p>
        <div className="mt-8 flex justify-center gap-2 sm:mt-12">
          <Link
            href="/sign-up"
            className="paysplit-cta inline-flex min-h-14 items-center rounded-sm bg-primary-500 px-4 text-xs sm:text-sm hover:bg-primary-600"
          >
            Get Started
          </Link>
          <Link
            href="/sign-in"
            className="paysplit-cta inline-flex min-h-14 items-center rounded-sm px-4 text-xs hover:bg-white/10 sm:text-sm"
          >
            Login
          </Link>
        </div>
        <ScrollReveal as="div" className="mx-auto mt-12 max-w-[1164px] pb-14">
          <div aria-hidden="true" className="flex justify-center">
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
        </ScrollReveal>
      </main>
    </div>
  );
}
