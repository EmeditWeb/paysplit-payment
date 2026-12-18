"use client";

import { useAuth } from "@clerk/nextjs";
import { visitPages } from "@paysplit/contracts";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { call, json } from "./api";

/** Tells the API which page the member opened, for the activity log. Only page names from a fixed list are sent. */
export function PageVisits() {
  const { getToken } = useAuth();
  const path = usePathname();
  const last = useRef("");
  useEffect(() => {
    // A receipt opens over the page they are on, so opening or closing one is not a visit to another page.
    if (path === last.current || (last.current && /^\/transactions\/./.test(path))) return;
    last.current = path;
    const page = path.split("/")[1] ?? "";
    if (!(visitPages as readonly string[]).includes(page)) return;
    void (async () => call(await getToken(), "/v1/me/page-visits", json("POST", { page })).catch(() => {}))();
  }, [path, getToken]);
  return null;
}
