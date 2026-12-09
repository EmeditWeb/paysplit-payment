import type { Metadata } from "next";
import { LoginPreview } from "@/screens/preview";
export const metadata: Metadata = {
  title: "Forgot Password",
  description: "Request a PaySplit Admin password reset.",
};

export default function Page() {
  return <LoginPreview recovery />;
}
