import type { Metadata } from "next";
import { AuthFlow } from "@/auth/auth-flow";

export const metadata: Metadata = {
  title: "Forgot Password",
  description: "Request a password reset for your PaySplit account.",
};

export default function Page() {
  return <AuthFlow flow="forgot-password" />;
}
