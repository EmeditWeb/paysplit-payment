"use client";

import { Toast } from "@paysplit/ui";
import { type ReactNode, useCallback, useEffect, useState } from "react";

export type Notice = {
  tone: "success" | "info" | "danger";
  title: string;
  /** Stays until something replaces it, for work that is still going on. */
  lasting?: boolean;
} | null;

const raise = (element: HTMLDivElement | null) => {
  if (element && !element.matches(":popover-open")) element.showPopover();
};

/**
 * One notice at a time. A popover, so it also shows above an open dialog instead of behind it. It clears itself,
 * because nothing outside an open dialog can be clicked. "corner" is the bottom right, clear of the phone menu.
 */
export function useNotice(place: "top" | "corner" = "top"): [ReactNode, (notice: Notice) => void] {
  const [{ value, key }, setNotice] = useState<{ value: Notice; key: number }>({ value: null, key: 0 });
  const show = useCallback((next: Notice) => setNotice((last) => ({ value: next, key: last.key + 1 })), []);
  useEffect(() => {
    if (!value || value.lasting) return;
    const timer = setTimeout(() => show(null), 6000);
    return () => clearTimeout(timer);
  }, [value, show]);
  const node = value ? (
    <div
      key={key}
      ref={raise}
      popover="manual"
      className={`inset-auto right-4 m-0 md:top-auto md:bottom-4 ${place === "corner" ? "bottom-28" : "top-4"} max-w-[calc(100vw-2rem)] border-0 bg-transparent p-0`}
    >
      <Toast
        tone={value.tone}
        title={value.title}
        onDismiss={() => show(null)}
        // The toast would otherwise place itself in the middle.
        {...(place === "corner" ? { durationMs: 0 } : {})}
      />
    </div>
  ) : null;
  return [node, show];
}
