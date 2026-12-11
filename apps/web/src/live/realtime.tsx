"use client";

import { useAuth } from "@clerk/nextjs";
import { useLiveUpdates } from "@paysplit/ui";
import { moneyApi } from "./split-api";

/** Keeps the member's open pages up to date. */
export function LiveUpdates() {
  const { getToken } = useAuth();
  useLiveUpdates(async () => moneyApi.realtime(await getToken()));
  return null;
}
