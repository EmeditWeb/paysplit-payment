import type { Metadata } from "next";
import { AuthFlow } from "@/auth/auth-flow";

export const metadata: Metadata = { title: "Sign In", description: "Sign in to your PaySplit account." };

export default function Page() {
  return <AuthFlow flow="sign-in" />;
}
