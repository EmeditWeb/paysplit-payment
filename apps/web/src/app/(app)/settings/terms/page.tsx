import type { Metadata } from "next";
import { AppPolicy } from "@/screens/app-policy";
import { termsSections } from "@/screens/policy-content";

export const metadata: Metadata = { title: "Terms of Service" };

export default function Page() {
  return <AppPolicy title="Terms of Service" sections={termsSections("/settings/privacy")} />;
}
