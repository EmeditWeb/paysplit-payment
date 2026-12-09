import { auth } from "@clerk/nextjs/server";
import type { ReactNode } from "react";

// Every page in this group belongs to a signed-in member; anyone else is sent to sign in.
export default async function MemberLayout({ children }: { children: ReactNode }) {
  await auth.protect();
  return children;
}
