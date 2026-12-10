"use client";

import { Toast } from "@paysplit/ui";
import { type ReactNode, useCallback, useEffect, useState } from "react";

export type Notice = { tone: "success" | "info" | "danger"; title: string } | null;

const raise = (element: HTMLDivElement | null) => {
  if (element && !element.matches(":popover-open")) element.showPopover();
};

/**
 * One notice at a time. A popover, so it also shows above an open dialog instead of behind it. It clears itself,
 * because nothing outside an open dialog can be clicked.
 */
export function useNotice(): [ReactNode, (notice: Notice) => void] {
  const [{ value, key }, setNotice] = useState<{ value: Notice; key: number }>({ value: null, key: 0 });
  const show = useCallback((next: Notice) => setNotice((last) => ({ value: next, key: last.key + 1 })), []);
  useEffect(() => {
    if (!value) return;
    const timer = setTimeout(() => show(null), 6000);
    return () => clearTimeout(timer);
  }, [value, show]);
  const node = value ? (
    <div
      key={key}
      ref={raise}
      popover="manual"
      className="inset-auto top-4 right-4 m-0 md:top-auto md:bottom-4 max-w-[calc(100vw-2rem)] border-0 bg-transparent p-0"
    >
      <Toast tone={value.tone} title={value.title} onDismiss={() => show(null)} />
    </div>
  ) : null;
  return [node, show];
}
