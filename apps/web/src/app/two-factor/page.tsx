import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadTwoFactor } from "@/live/account";
import { TwoFactorSignIn } from "@/live/two-factor";

export const metadata: Metadata = {
  title: "Two-factor Authentication",
  description: "Enter a code from your authenticator app to finish signing in.",
};

export default async function Page() {
  await auth.protect();
  if ((await loadTwoFactor())?.passed) redirect("/dashboard");
  return <TwoFactorSignIn />;
}
