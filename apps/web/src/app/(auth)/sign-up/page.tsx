import type { Metadata } from "next";
import { AuthFlow } from "@/auth/auth-flow";

export const metadata: Metadata = {
  title: "Create an Account",
  description: "Create your PaySplit account to set up automatic salary splits.",
};

export default function Page() {
  return <AuthFlow flow="sign-up" />;
}
