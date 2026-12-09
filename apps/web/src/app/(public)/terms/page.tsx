import Link from "next/link";
import { marketingMetadata } from "@/screens/marketing-metadata";
import { PolicyPage, type PolicySection } from "@/screens/policy-page";

const title = "Terms and Conditions";
const summary =
  "The proposed conditions for opening an account, setting split rules, and using PaySplit to manage your salary.";
export const metadata = marketingMetadata("/terms", title, summary, false);

const sections: readonly PolicySection[] = [
  {
    id: "service",
    title: "The PaySplit service",
    body: (
      <p>
        PaySplit helps you manage confirmed salary payments in Nigerian naira. You can direct money to wallets
        within PaySplit or to external bank accounts you save as beneficiaries. A wallet groups money for a
        purpose within PaySplit. Salary account and transfer services depend on the relevant banking or
        payment provider.
      </p>
    ),
  },
  {
    id: "your-account",
    title: "Your account and verification",
    body: (
      <p>
        Provide accurate account and verification information and keep it up to date. Identity checks may be
        required before a salary account is issued or you can move money. Keep your sign-in credentials and
        verification codes private and report activity you do not recognise.
      </p>
    ),
  },
  {
    id: "split-rules",
    title: "Salary payments and split rules",
    body: (
      <p>
        Check the amounts, destinations, and priorities in your active rules. PaySplit runs eligible rules
        after the incoming salary payment is confirmed. Percentage rules use that confirmed payment as their
        base. Rules that cannot be funded in full are skipped. Money that remains unallocated stays in the
        salary account.
      </p>
    ),
  },
  {
    id: "transfers",
    title: "Transfers and records",
    body: (
      <p>
        Check beneficiary details before saving a rule that uses them. External processing times can depend on
        banks and payment providers. Review the transaction status and reference before trying a transfer
        again. Check any provider terms and fees shown for an action before you confirm it.
      </p>
    ),
  },
  {
    id: "use-and-support",
    title: "Permitted use and account help",
    body: (
      <p>
        Use PaySplit only for lawful purposes and only use accounts you are authorised to access. For a
        transaction dispute or a question about your account, keep the relevant transaction reference
        available. Read the{" "}
        <Link href="/privacy" className="font-semibold text-primary-700 underline">
          Privacy Policy
        </Link>{" "}
        for information about personal data.
      </p>
    ),
  },
];

export default function Terms() {
  return <PolicyPage title={title} summary={summary} sections={sections} />;
}
