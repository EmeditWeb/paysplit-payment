"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Reloads the page's data when the API says something changed, so nothing has to poll. Listens with the browser's
 * own EventSource; the address is valid for an hour, so a dropped connection asks for a new one. `onChange` also hears
 * about each change.
 */
export function useLiveUpdates(getAddress: () => Promise<{ url: string } | null>, onChange?: () => void) {
  const router = useRouter();
  const address = useRef(getAddress);
  address.current = getAddress;
  const heard = useRef(onChange);
  heard.current = onChange;
  useEffect(() => {
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reload: ReturnType<typeof setTimeout> | undefined;
    let wait = 5000;
    let stopped = false;
    let dropped = false;
    const refresh = () => {
      heard.current?.();
      clearTimeout(reload);
      reload = setTimeout(() => router.refresh(), 300);
    };
    const retry = () => {
      source?.close();
      dropped = true;
      timer = setTimeout(() => void connect(), wait);
      wait = Math.min(wait * 2, 300_000);
    };
    async function connect() {
      try {
        const access = await address.current();
        if (stopped || !access) return;
        source = new EventSource(access.url);
        source.onopen = () => {
          wait = 5000;
          // Something may have changed while we weren't listening.
          if (dropped) refresh();
          dropped = false;
        };
        source.onmessage = refresh;
        source.onerror = retry;
      } catch {
        if (!stopped) retry();
      }
    }
    void connect();
    return () => {
      stopped = true;
      source?.close();
      clearTimeout(timer);
      clearTimeout(reload);
    };
  }, [router]);
}
