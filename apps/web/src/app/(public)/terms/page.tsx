import { marketingMetadata } from "@/screens/marketing-metadata";
import { termsSections } from "@/screens/policy-content";
import { PolicyPage } from "@/screens/policy-page";

const title = "Terms and Conditions";
const summary =
  "The proposed conditions for opening an account, setting split rules, and using PaySplit to manage your salary.";
export const metadata = marketingMetadata("/terms", title, summary, false);

export default function Terms() {
  return <PolicyPage title={title} summary={summary} sections={termsSections("/privacy")} />;
}
