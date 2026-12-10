import { marketingMetadata } from "@/screens/marketing-metadata";
import { privacySections } from "@/screens/policy-content";
import { PolicyPage } from "@/screens/policy-page";

const title = "Privacy Policy";
const summary =
  "An overview of the personal information involved in using PaySplit, how it supports the service, and the rights you can exercise.";
export const metadata = marketingMetadata("/privacy", title, summary, false);

export default function Privacy() {
  return <PolicyPage title={title} summary={summary} sections={privacySections} />;
}
