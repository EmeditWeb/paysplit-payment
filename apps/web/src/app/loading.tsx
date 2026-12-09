"use client";

import { usePathname } from "next/navigation";
import { ScreenLoading } from "@/screens/screen-loading";

export default function Loading() {
  const pathname = usePathname();
  if (pathname === "/" || pathname === "/sign-in" || pathname === "/sign-up") return null;
  return <ScreenLoading route />;
}
