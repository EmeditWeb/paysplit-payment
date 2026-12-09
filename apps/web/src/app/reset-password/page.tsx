import type { Metadata } from "next";
import { AuthFlow } from "@/auth/auth-flow";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Set a new password for your PaySplit account.",
};

export default function Page() {
  return <AuthFlow flow="reset-password" />;
}
