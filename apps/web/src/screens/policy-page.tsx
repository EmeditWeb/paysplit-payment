import Link from "next/link";
import type { ReactNode } from "react";
import { PublicHero, publicLink, publicWrap } from "./public-site";

export type PolicySection = { id: string; title: string; body: ReactNode };

export function PolicyPage({
  title,
  summary,
  sections,
}: {
  title: string;
  summary: string;
  sections: readonly PolicySection[];
}) {
  return (
    <>
      <PublicHero title={title} summary={summary} />
      <div
        className={`${publicWrap} grid items-start gap-6 py-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:py-12`}
      >
        <nav
          aria-label="On this page"
          className="rounded-[20px] border border-border bg-surface p-4 lg:sticky lg:top-6"
        >
          <h2 className="px-2 text-sm font-semibold">On this page</h2>
          <ul className="mt-2 grid sm:grid-cols-2 lg:grid-cols-1">
            {sections.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`} className={`${publicLink} px-2`}>
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 rounded-[20px] border border-border bg-surface p-5 sm:p-8">
          <p className="rounded-xl border border-primary-150 bg-primary-50 p-4 text-sm leading-relaxed text-primary-800">
            Draft for review. This document has no effective date.
          </p>
          {sections.map(({ id, title, body }) => (
            <section key={id} id={id} className="mt-7 scroll-mt-5">
              <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
              <div className="mt-2 space-y-3 leading-relaxed text-gray-700">{body}</div>
            </section>
          ))}
          <Link href="/contact" className={`${publicLink} mt-6`}>
            Contact PaySplit
          </Link>
        </div>
      </div>
    </>
  );
}
