import type { Metadata } from "next";
import { AppPolicy } from "@/screens/app-policy";
import { privacySections } from "@/screens/policy-content";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function Page() {
  return <AppPolicy title="Privacy Policy" sections={privacySections} />;
}
