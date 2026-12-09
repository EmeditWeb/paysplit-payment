"use client";

import { usePathname } from "next/navigation";
import { ScreenLoading } from "@/screens/screen-loading";

export default function Loading() {
  return usePathname() === "/" ? null : <ScreenLoading route />;
}
