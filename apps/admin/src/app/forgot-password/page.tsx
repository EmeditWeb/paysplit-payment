import type { Metadata } from "next";
import { AdminSignIn } from "@/auth/admin-sign-in";

export const metadata: Metadata = {
  title: "Forgot Password",
  description: "Request a PaySplit Admin password reset.",
};

export default function Page() {
  return <AdminSignIn recovery />;
}
