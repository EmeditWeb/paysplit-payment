import Link from "next/link";
import type { PolicySection } from "./policy-page";

// Shown on the public site and inside the app, so both always say the same thing.

/** `privacyHref` keeps members inside the app and visitors on the public site. */
export const termsSections = (privacyHref: string): readonly PolicySection[] => [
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
        base. Rules that cannot be funded in full are skipped, and so are bank transfers under ₦100. Money
        that remains unallocated stays in the salary account.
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
        <Link href={privacyHref} className="font-semibold text-primary-700 underline">
          Privacy Policy
        </Link>{" "}
        for information about personal data.
      </p>
    ),
  },
];

export const privacySections: readonly PolicySection[] = [
  {
    id: "information",
    title: "Information involved",
    body: (
      <p>
        Account information includes your name, email, and contact details. Identity verification may use a
        Bank Verification Number (BVN) or National Identification Number (NIN), as well as a selfie to check
        liveness. Salary setup includes employer and payday details, expected salary, wallet and beneficiary
        details, and split rules. Payments generate transaction records and references.
      </p>
    ),
  },
  {
    id: "use",
    title: "Why information is used",
    body: (
      <p>
        Account and identity information supports sign-in, verification, and eligibility checks. Salary
        details and rules support allocation previews and confirmed payments. Transaction and security records
        support receipts, investigations, and account protection. The web app stores your theme preference in
        your browser when you select it.
      </p>
    ),
  },
  {
    id: "providers",
    title: "Service providers and access",
    body: (
      <p>
        Providing the service can involve identity verification, authentication, and banking or payment
        providers. For example, a bank or payment provider may need destination details and a reference to
        process a transfer. The published notice will identify the responsible company, the relevant recipient
        categories, and any applicable safeguards for transfers outside Nigeria.
      </p>
    ),
  },
  {
    id: "retention",
    title: "Retention and security",
    body: (
      <p>
        The product design limits access by role and masks sensitive identifiers in the interface. The
        published policy will specify how long records are kept or the criteria for determining retention,
        including where records must be kept to meet legal or operational requirements.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your privacy rights",
    body: (
      <p>
        Depending on the circumstances, Nigerian data protection law provides rights to access and correct
        personal data, request deletion or restriction, object to certain processing, and receive a portable
        copy of eligible data. You may withdraw consent where it is the basis for processing and may complain
        to the Nigeria Data Protection Commission.{" "}
        <a
          className="font-semibold text-primary-700 underline"
          href="https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf"
        >
          Nigeria Data Protection Act 2023
        </a>
      </p>
    ),
  },
];
