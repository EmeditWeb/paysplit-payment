import { marketingMetadata } from "@/screens/marketing-metadata";
import { PolicyPage, type PolicySection } from "@/screens/policy-page";

const title = "Privacy Policy";
const summary =
  "An overview of the personal information involved in using PaySplit, how it supports the service, and the rights you can exercise.";
export const metadata = marketingMetadata("/privacy", title, summary, false);

const sections: readonly PolicySection[] = [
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

export default function Privacy() {
  return <PolicyPage title={title} summary={summary} sections={sections} />;
}
