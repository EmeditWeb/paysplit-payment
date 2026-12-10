"use client";

import { useRouter } from "next/navigation";
import { ScreenContent, WebFrame } from "@/screens/shared";

/** Shown when the API can't be reached, so missing data is never mistaken for an empty account. */
export function LiveUnavailable({ title, active }: { title: string; active?: string }) {
  const router = useRouter();
  return (
    <WebFrame title={title} {...(active ? { active } : {})}>
      <ScreenContent
        status="error"
        message="We couldn't load your details. Please try again."
        onRetry={() => router.refresh()}
      >
        {null}
      </ScreenContent>
    </WebFrame>
  );
}
