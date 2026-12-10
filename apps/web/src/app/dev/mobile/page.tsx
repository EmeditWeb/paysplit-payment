import Link from "next/link";

const sections = [
  {
    name: "Authentication",
    screen: "auth",
    entries: [
      ["Sign in", "sign-in"],
      ["Sign up", "sign-up"],
      ["Email code", "verify-email"],
      ["Forgot password", "forgot-password"],
      ["Reset password", "reset-password"],
      ["Account created", "welcome"],
    ],
  },
  {
    name: "Profile verification",
    screen: "kyc",
    entries: [
      ["Profile basics", "profile"],
      ["Nigeria identity", "nigeria"],
      ["International identity", "international"],
      ["Verify BVN", "verify"],
      ["Verify NIN", "verify-nin"],
      ["Biometric liveness", "liveness"],
      ["Identity approved", "approved"],
    ],
  },
  {
    name: "Salary setup",
    screen: "setup",
    entries: [
      ["Salary information", "income"],
      ["Link bank account", "bank"],
      ["Link debit card", "card"],
      ["First wallet", "wallet"],
      ["First beneficiary", "recipient"],
      ["First split rule", "rule"],
      ["Setup complete", "complete"],
    ],
  },
  {
    name: "Home",
    screen: "dashboard",
    entries: [
      ["Dashboard", ""],
      ["Before first deposit", "before-deposit"],
      ["Before verification", "before-verification"],
      ["Notifications", "notifications"],
      ["Account details", "profile"],
      ["Account setup: Continue to KYC", "onboarding"],
      ["Account setup: Continue to Setup Checklist", "onboarding-setup"],
      ["Account setup: Go to Dashboard", "onboarding-complete"],
      ["Sign out", "signOut"],
    ],
  },
  {
    name: "History",
    screen: "history",
    entries: [
      ["History", ""],
      ["No transactions", "", "empty"],
      ["Transaction details", "", "default", "receipt"],
    ],
  },
  {
    name: "Destinations",
    screen: "destinations",
    entries: [
      ["Wallets", ""],
      ["Wallet details", "", "default", "detail"],
      ["Create wallet", "create-wallet"],
      ["Wallet created", "", "success"],
      ["Move money", "move", "default", "detail"],
      ["Edit wallet", "edit", "default", "detail"],
      ["Beneficiaries", "beneficiaries"],
      ["Add beneficiary", "add-beneficiary"],
      ["Beneficiary details", "beneficiary", "default", "detail"],
      ["No beneficiaries", "beneficiaries", "empty"],
    ],
  },
  {
    name: "Split rules",
    screen: "rules",
    entries: [
      ["Salary rules", ""],
      ["Create split rule", "create"],
      ["Rule created", "", "success"],
      ["Split rule details", "detail"],
    ],
  },
  {
    name: "Profile",
    screen: "settings",
    entries: [
      ["Profile menu", ""],
      ["Account details", "account"],
      ["Notification preference", "notifications"],
      ["Change password", "security"],
      ["Device management", "devices"],
      ["Salary details", "salary"],
    ],
  },
  {
    name: "Analytics and shared states",
    screen: "analytics",
    entries: [
      ["Analytics", ""],
      ["Loading dashboard", "", "loading", "dashboard"],
      ["Dashboard error", "", "error", "dashboard"],
    ],
  },
] as const;

export default function MobileReviewIndex() {
  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold">PaySplit App Design review</h1>
        <p className="mt-2 text-sm text-gray-700">Sample data for comparing the phone and web layouts.</p>
      </div>
      <Link
        href="/dev/security"
        className="flex min-h-12 w-fit items-center rounded text-sm font-medium text-primary-700 focus-visible:outline-2 focus-visible:outline-primary-600"
      >
        Review two-factor authentication, biometrics and sign-in challenges
      </Link>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map(({ name, screen, entries }) => (
          <section key={name} className="min-w-0 rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-2 font-semibold">{name}</h2>
            <ul className="divide-y divide-border">
              {entries.map(([label, variant, state, route]) => (
                <li key={label}>
                  <Link
                    prefetch={false}
                    href={{
                      pathname: `/dev/mobile/${route ?? screen}`,
                      query: { variant, state: state ?? "default" },
                    }}
                    className="flex min-h-11 items-center rounded px-1 text-sm font-medium text-primary-700 focus-visible:outline-2 focus-visible:outline-primary-600"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
