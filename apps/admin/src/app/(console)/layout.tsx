import type { ReactNode } from "react";
import { requireStaff } from "@/auth/staff";

// The whole console is staff only. Pages that need more (paying in, managing roles) check again.
export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  await requireStaff();
  return children;
}
