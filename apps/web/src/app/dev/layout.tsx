import { notFound } from "next/navigation";
import type { ReactNode } from "react";

// Design previews with sample data: local development and preview deploys only, never production.
export default function DevPreviewLayout({ children }: { children: ReactNode }) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return children;
}
