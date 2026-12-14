"use client";

import { useAuth } from "@clerk/nextjs";
import { visitPages } from "@paysplit/contracts";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { call, json } from "./api";

/** Tells the API which page the member opened, for the activity log. Only page names from a fixed list are sent. */
export function PageVisits() {
  const { getToken } = useAuth();
  const path = usePathname();
  useEffect(() => {
    const page = path.split("/")[1] ?? "";
    if (!(visitPages as readonly string[]).includes(page)) return;
    void (async () => call(await getToken(), "/v1/me/page-visits", json("POST", { page })).catch(() => {}))();
  }, [path, getToken]);
  return null;
}
