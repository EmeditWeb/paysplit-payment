import type { PolicySection } from "./policy-page";
import { WebFrame } from "./shared";

/** Terms or privacy inside the app: our own header and a way back to the profile, not the public site's. */
export function AppPolicy({ title, sections }: { title: string; sections: readonly PolicySection[] }) {
  return (
    <WebFrame title={title} mobile={{ title, back: "/settings", hideNavigation: true, actions: null }}>
      <div className="mx-auto grid max-w-3xl gap-4">
        <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-field-hint">
          Draft for review. This document has no effective date.
        </p>
        {sections.map(({ id, title: heading, body }) => (
          <section key={id} className="rounded-[20px] border border-border bg-surface px-4 py-4">
            <h2 className="mb-2 text-base font-semibold">{heading}</h2>
            <div className="text-sm leading-6 text-field-label">{body}</div>
          </section>
        ))}
      </div>
    </WebFrame>
  );
}
