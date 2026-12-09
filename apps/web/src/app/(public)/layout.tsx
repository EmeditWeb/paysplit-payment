import type { ReactNode } from "react";
import { PublicFooter, PublicHeader } from "@/screens/public-site";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div data-paysplit-fixed-theme className="flex min-h-dvh flex-col bg-canvas text-charcoal">
      <PublicHeader />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
