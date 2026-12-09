import type { Metadata } from "next";
import { LoginPreview } from "@/screens/preview";
export const metadata: Metadata = { title: "Sign In", description: "Sign in to PaySplit Admin." };

export default function Page() {
  return <LoginPreview />;
}
