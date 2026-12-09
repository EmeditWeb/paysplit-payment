import { Brand } from "@paysplit/ui";
import Link from "next/link";
import type { ReactNode } from "react";

export const publicNavLinks = [
  { href: "/about", label: "About PaySplit" },
  { href: "/blog", label: "Blog" },
  { href: "/contact", label: "Contact" },
] as const;

const legalLinks = [
  { href: "/terms", label: "Terms and Conditions" },
  { href: "/privacy", label: "Privacy Policy" },
];
const focus =
  "rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";
export const publicLink = `inline-flex min-h-11 items-center text-sm font-semibold text-primary-700 hover:underline ${focus}`;
export const publicCta = `paysplit-cta inline-flex min-h-11 items-center justify-center bg-primary-500 px-5 py-2.5 text-sm font-semibold text-[#071829] hover:bg-primary-400 ${focus}`;
export const publicWrap = "mx-auto w-full max-w-6xl px-4 sm:px-7";

export function PublicHeader() {
  return (
    <header className="border-b border-border bg-surface">
      <div
        className={`${publicWrap} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]`}
      >
        <Link
          href="/"
          aria-label="PaySplit home"
          className={`col-start-1 row-start-1 inline-flex min-h-11 w-fit items-center ${focus}`}
        >
          <Brand label="PaySplit" prominent />
        </Link>
        <nav
          aria-label="Main navigation"
          className="col-span-2 row-start-2 flex flex-wrap gap-x-5 md:col-span-1 md:col-start-2 md:row-start-1"
        >
          {publicNavLinks.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={`inline-flex min-h-11 items-center text-sm font-medium hover:text-primary-700 ${focus}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <Link
          href="/sign-in"
          className={`${publicLink} col-start-2 row-start-1 justify-self-end md:col-start-3`}
        >
          Log in
        </Link>
      </div>
    </header>
  );
}

export function PublicFooter({ landing = false }: { landing?: boolean }) {
  return (
    <footer
      className={
        landing ? "border-t border-white/15 bg-[#0a1420] text-white" : "border-t border-border bg-surface"
      }
    >
      <div className={`${publicWrap} flex flex-wrap items-center justify-between gap-x-8 gap-y-1 py-4`}>
        <Link href="/" aria-label="PaySplit home" className={`inline-flex min-h-11 items-center ${focus}`}>
          <Brand label="PaySplit" tone={landing ? "light" : "dark"} />
        </Link>
        <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-2">
          {[...publicNavLinks, ...legalLinks].map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={`inline-flex min-h-12 min-w-12 items-center justify-center px-2.5 text-sm hover:underline ${focus}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

export function PublicHero({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children?: ReactNode;
}) {
  return (
    <div className="bg-[#0b1526] text-white [background-image:radial-gradient(ellipse_at_86%_12%,#1f4b77,transparent_60%)]">
      <div
        className={`${publicWrap} grid items-center gap-8 py-12 sm:py-16 ${children ? "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]" : ""}`}
      >
        <div className="paysplit-page-enter">
          <h1 className="max-w-3xl text-[clamp(2.125rem,6vw,4.5rem)] leading-[1.03] font-semibold tracking-tight">
            {title}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#c8dbef] sm:text-lg">{summary}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
