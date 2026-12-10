import type { Metadata } from "next";
import Link from "next/link";
import { beneficiaries, transactions, wallets } from "@/screens/fixtures";
import { ThemeToggle } from "@/screens/theme-toggle";

const walletId = wallets[0]?.id;
const beneficiaryId = beneficiaries[0]?.id;
const receiptId = transactions[0]?.id;
const admin = "http://localhost:3001";
const employee = "9b70ebbc-8212-4a62-aaf3-10cbf2d821e3";
const groups = [
  {
    name: "Landing and authentication",
    links: [
      ["Landing", "/"],
      ["Alternate landing", "/?variant=cards"],
      ["Sign in", "/sign-in"],
      ["Sign up", "/sign-up"],
      ["Verify email", "/verify-email"],
      ["Account confirmed", "/verify-email?welcome=1"],
      ["Forgot password", "/forgot-password"],
      ["Reset password", "/reset-password"],
    ],
  },
  {
    name: "Identity verification",
    links: [
      ["Profile basics", "/kyc"],
      ["Nigerian ID", "/kyc?step=nigeria"],
      ["International ID", "/kyc?step=international"],
      ["Verify BVN code", "/kyc?step=verify&method=BVN"],
      ["Verify NIN code", "/kyc?step=verify&method=NIN"],
      ["Biometric liveness", "/kyc?step=liveness"],
      ["Identity approved", "/kyc?step=approved"],
      ["Verification error", "/kyc?state=error"],
    ],
  },
  {
    name: "Setup",
    links: [
      ["Salary information", "/setup"],
      ["Link bank", "/setup?step=bank"],
      ["Link debit card", "/setup?step=card"],
      ["First wallet", "/setup?step=wallet"],
      ["First recipient", "/setup?step=recipient"],
      ["First rule", "/setup?step=rule"],
      ["Setup complete", "/setup?step=complete"],
    ],
  },
  {
    name: "Dashboard and analytics",
    links: [
      ["Dashboard", "/dashboard"],
      ["Profile", "/dashboard?variant=profile"],
      ["Sign out", "/dashboard?variant=signOut"],
      ["Onboarding required", "/dashboard?variant=kyc"],
      ["Setup required", "/dashboard?variant=setup"],
      ["Onboarding checklist", "/dashboard?variant=onboarding"],
      ["Analytics", "/analytics"],
      ["Loading dashboard", "/dashboard?state=loading"],
    ],
  },
  {
    name: "Transactions and destinations",
    links: [
      ["Transactions", "/transactions"],
      ["Receipt", `/transactions/${receiptId}`],
      ["Empty ledger", "/transactions?state=empty"],
      ["Wallets", "/destinations"],
      ["Create wallet", "/destinations?action=wallet"],
      ["Wallet detail", `/destinations/wallets/${walletId}`],
      ["Move funds", `/destinations/wallets/${walletId}?action=move`],
      ["Beneficiaries", "/destinations?tab=beneficiaries"],
      ["Add beneficiary", "/destinations?action=beneficiary"],
      ["Beneficiary detail", `/destinations/beneficiaries/${beneficiaryId}`],
    ],
  },
  {
    name: "Rules and settings",
    links: [
      ["Split rules", "/split-rules"],
      ["Create split rule", "/split-rules?action=create"],
      ["Profile", "/settings"],
      ["Security", "/settings?tab=security"],
      ["Security flows and states", "/dev/security"],
      ["Devices", "/settings?tab=devices"],
      ["Notifications", "/settings?tab=notifications"],
      ["Salary details", "/settings?tab=salary"],
    ],
  },
  {
    name: "Admin",
    links: [
      ["Admin sign in", `${admin}/sign-in`],
      ["Overview", admin],
      ["All users", `${admin}/users`],
      ["Test pay-in", `${admin}/users?action=pay`],
      ["Financial activity", `${admin}/users/${employee}`],
      ["User split rules", `${admin}/users/${employee}?tab=rules`],
      ["User wallets", `${admin}/users/${employee}?tab=wallets`],
      ["User beneficiaries", `${admin}/users/${employee}?tab=beneficiaries`],
      ["User account and KYC", `${admin}/users/${employee}?tab=details`],
      ["Admin settings", `${admin}/settings`],
    ],
  },
];
export const metadata: Metadata = {
  title: "Screen Review",
  description: "Review PaySplit web and admin layouts with fixture data.",
};

export default function ScreensIndex() {
  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8">
      <ThemeToggle className="float-right ml-4" />
      <h1 className="text-3xl font-semibold">PaySplit web screen review</h1>
      <p className="mt-2 text-sm text-gray-700">Customer and admin screens using local fixtures.</p>
      <Link
        href="/dev/mobile"
        className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-700 focus-visible:outline-2 focus-visible:outline-primary-600"
      >
        Open the App Design gallery
      </Link>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((group) => (
          <section key={group.name} className="min-w-0 rounded-[20px] border border-border bg-surface p-5">
            <h2 className="font-semibold">{group.name}</h2>
            <ul className="mt-2 divide-y divide-border">
              {group.links.map(([label, href]) =>
                href && label ? (
                  <li key={href}>
                    <Link
                      prefetch={false}
                      href={href}
                      className="flex min-h-11 items-center rounded-sm px-1 text-sm text-primary-700 hover:bg-primary-50 focus-visible:outline-2 focus-visible:outline-primary-600"
                    >
                      {label}
                    </Link>
                  </li>
                ) : null,
              )}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
