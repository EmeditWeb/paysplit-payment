"use client";

import { type ReactNode, useEffect, useEffectEvent, useState } from "react";

const exitMs = 180;

export function TimedToast({
  children,
  durationMs,
  onDismiss,
}: {
  children: ReactNode;
  durationMs: number;
  onDismiss?: (() => void) | undefined;
}) {
  const [phase, setPhase] = useState<"shown" | "leaving" | "gone">("shown");
  const dismiss = useEffectEvent(() => onDismiss?.());

  useEffect(() => {
    const exit = window.setTimeout(() => setPhase("leaving"), durationMs);
    const remove = window.setTimeout(() => {
      setPhase("gone");
      dismiss();
    }, durationMs + exitMs);

    return () => {
      window.clearTimeout(exit);
      window.clearTimeout(remove);
    };
  }, [durationMs]);

  if (phase === "gone") return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto w-fit max-w-[calc(100%-2rem)]"
      data-toast-phase={phase}
    >
      <div className="paysplit-timed-toast pointer-events-auto">{children}</div>
    </div>
  );
}
