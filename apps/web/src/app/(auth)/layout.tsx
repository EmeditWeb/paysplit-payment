import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

// Sign-in and sign-up are for signed-out visitors only.
export default async function SignedOutLayout({ children }: { children: ReactNode }) {
  if ((await auth()).userId) redirect("/dashboard");
  return children;
}
