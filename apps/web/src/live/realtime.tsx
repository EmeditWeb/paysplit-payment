"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { moneyApi } from "./split-api";

/**
 * Reloads the page's data when the API says something changed, so nothing has to poll. Listens with the browser's
 * own EventSource; the address is valid for an hour, so a dropped connection asks for a new one.
 */
export function LiveUpdates() {
  const { getToken } = useAuth();
  const router = useRouter();
  useEffect(() => {
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reload: ReturnType<typeof setTimeout> | undefined;
    let wait = 5000;
    let stopped = false;
    let dropped = false;
    const refresh = () => {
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
        const access = await moneyApi.realtime(await getToken());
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
  }, [getToken, router]);
  return null;
}
