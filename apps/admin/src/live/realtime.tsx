"use client";

import { useAuth } from "@clerk/nextjs";
import type { RealtimeAccess } from "@paysplit/contracts";
import { useLiveUpdates } from "@paysplit/ui";
import { call } from "./api";
import { liveEvent } from "./bell";

/** Keeps open admin pages up to date when a salary, transfer, sign-up or ID check happens. */
export function LiveUpdates() {
  const { getToken } = useAuth();
  useLiveUpdates(
    async () => call<RealtimeAccess>(await getToken(), "/v1/admin/realtime"),
    // The bell reloads its own list; the pages refresh as before.
    () => window.dispatchEvent(new Event(liveEvent)),
  );
  return null;
}
