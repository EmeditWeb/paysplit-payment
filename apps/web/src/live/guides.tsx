"use client";

import { useAuth } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { type ReactNode, useMemo } from "react";
import { GuideProvider } from "@/screens/product-guide";
import { guideApi } from "./guide-api";

export function MemberGuides({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const { getToken, userId } = useAuth();
  const pathname = usePathname();
  const store = useMemo(
    () => ({
      read: async () => guideApi.read(await getToken()),
      mark: async (guide: Parameters<typeof guideApi.mark>[1]) => guideApi.mark(await getToken(), guide),
      clear: async () => guideApi.clear(await getToken()),
    }),
    [getToken],
  );
  if (!enabled || !userId || pathname === "/kyc" || pathname === "/setup") return children;
  return (
    <GuideProvider key={userId} store={store}>
      {children}
    </GuideProvider>
  );
}
