import type { ReactNode } from "react";
import { Brand } from "./brand";

// Full-page state for 404s and unexpected errors. Not in Figma; built from the same tokens.
export function StatusPage({
  code,
  title,
  message,
  actions,
  reference,
}: {
  code: string;
  title: string;
  message: string;
  actions: ReactNode;
  /** Shown so support can trace the problem, e.g. an error digest or request id. */
  reference?: string | undefined;
}) {
  return (
    <main className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex h-16 items-center border-b border-border bg-surface px-9">
        <Brand />
      </header>
      <section aria-labelledby="status-title" className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="w-full max-w-md text-center">
          <p className="text-sm font-semibold tracking-wide text-primary-500">{code}</p>
          <h1 id="status-title" className="mt-3 text-3xl font-semibold text-charcoal">
            {title}
          </h1>
          <p className="mt-3 text-base text-gray-700">{message}</p>
          <div className="mt-8 flex flex-col gap-3">{actions}</div>
          {reference ? <p className="mt-6 text-xs text-gray-600">Reference: {reference}</p> : null}
        </div>
      </section>
    </main>
  );
}
