type Step = { anchor: string; title: string; text: string; fallback?: string };

const step = (anchor: string, title: string, text: string, fallback?: string): Step => ({
  anchor,
  title,
  text,
  ...(fallback ? { fallback } : {}),
});

const cashFlow = step(
  "cash-flow",
  "Monthly cash flow",
  "See what your rules sent to wallets and beneficiaries each month.",
);
const partition = step(
  "salary-partition",
  "Salary partition",
  "See how your latest salary was split and what remains.",
);
const exportStep = step(
  "export-statement",
  "Export a statement",
  "Choose a date range and download your statement as a PDF or CSV.",
);
const balance = step(
  "salary-balance",
  "Salary balance",
  "This is your salary account. Use the eye to hide the balance.",
);
const details = step(
  "account-details",
  "Account details",
  "Find your account number and send money to a PaySplit member. In test mode you can send a test salary here.",
);
const runNow = step(
  "run-now",
  "Run skipped rules",
  "Use Run now when available to pay skipped rules from your salary account. You can also find it in Split Rules.",
  "run-now-link",
);
const username = step(
  "username",
  "Username",
  "Friends can send you money using your @username. You can change it once every six months.",
);
const accountId = step(
  "account-id",
  "Account ID",
  "Friends can also send money to your nine-digit PaySplit ID.",
);
const twoFactor = step(
  "two-factor",
  "Two-factor authentication",
  "Use an authenticator app to add a second check when signing in.",
);
const biometrics = step("biometrics", "Biometrics", "Biometric sign-in is coming soon.");
const devices = step(
  "manage-devices",
  "Manage devices",
  "Review where you are signed in and sign out of other devices.",
);
const paymentPin = step(
  "payment-pin",
  "Payment PIN",
  "Set a four-digit PIN. PaySplit asks for it before money leaves your account.",
);
const signOut = step("sign-out", "Sign out", "End your session on this device.");
const channels = step(
  "notification-channels",
  "Notification channels",
  "Choose which alerts you receive by push, SMS or email.",
);
const alerts = step(
  "notification-alerts",
  "Choose alerts",
  "Use the switches to change the alerts you receive.",
);
const salary = step(
  "salary-settings",
  "Salary income source",
  "Enter your employer, expected monthly salary and payday for your split plan.",
);
const security = step("password-settings", "Password", "Change the password you use to sign in.");
const deviceList = step(
  "device-list",
  "Signed-in devices",
  "Check which device you are using and revoke access for other devices.",
);
const allocation = step(
  "rule-allocation",
  "Salary allocation",
  "See how much of your salary is allocated and what stays in your account.",
);
const allocationType = step(
  "add-rule",
  "Fixed amount or percentage",
  "Add a rule and choose a fixed amount or a percentage of the money received.",
);
const priority = step(
  "rule-priority",
  "Rule priority",
  "Smaller priority numbers run first. Choose Edit on a rule to change its priority.",
  "add-rule",
);
const status = step(
  "rule-status",
  "Rule status",
  "Active rules can run automatically. Drafts wait for verification, and paused rules wait for you to resume them.",
);
const wallets = step("wallet-tab", "Wallets", "Save part of your salary in a wallet for a goal or expense.");
const beneficiaries = step(
  "beneficiary-tab",
  "Beneficiaries",
  "Save an external bank account so a rule can pay it.",
);
const filters = step(
  "ledger-filters",
  "Filter activity",
  "Search by name or reference and filter the types of activity you want to see.",
);
const transfers = step(
  "ledger-transfers",
  "Transfers",
  "Choose Transfers to see money sent to or received from PaySplit members.",
);
const receipts = step(
  "ledger-receipt",
  "Open a receipt",
  "Open a transaction to see its status, details and export option.",
  "ledger-filters",
);

export const guides = {
  dashboard: {
    desktop: [
      balance,
      details,
      partition,
      cashFlow,
      runNow,
      exportStep,
      step(
        "desktop-profile",
        "Profile menu",
        "Open your profile to change your photo, manage settings or sign out.",
      ),
    ],
    mobile: [
      balance,
      details,
      partition,
      cashFlow,
      runNow,
      exportStep,
      step(
        "mobile-profile",
        "Profile menu",
        "Tap your photo to open your profile, manage settings or sign out.",
      ),
    ],
  },
  profile: {
    desktop: [username, accountId, twoFactor, biometrics, devices, paymentPin, signOut],
    mobile: [username, accountId, twoFactor, devices, biometrics, paymentPin, signOut],
  },
  "split-rules": {
    desktop: [allocation, priority, allocationType, status],
    mobile: [allocation, allocationType, priority, status],
  },
  destinations: {
    desktop: [
      wallets,
      beneficiaries,
      step("add-destination", "Add a destination", "Create a wallet or add a beneficiary for your rules."),
    ],
    mobile: [wallets, beneficiaries],
  },
  transactions: { desktop: [filters, transfers, receipts], mobile: [filters, transfers, receipts] },
  analytics: {
    desktop: [
      step(
        "analytics-totals",
        "Money in and out",
        "Review confirmed income and the amount distributed by your rules.",
      ),
      cashFlow,
      partition,
      exportStep,
    ],
    mobile: [
      step(
        "analytics-totals",
        "Money in and out",
        "Review confirmed income and the amount distributed by your rules.",
      ),
      partition,
      cashFlow,
      exportStep,
    ],
  },
  security: { desktop: [security, twoFactor, biometrics, paymentPin], mobile: [security, paymentPin] },
  notifications: { desktop: [channels, alerts], mobile: [alerts] },
  devices: { desktop: [deviceList], mobile: [deviceList] },
  salary: {
    desktop: [
      salary,
      step(
        "salary-payday",
        "Expected payday",
        "Choose the day you normally get paid. Your rules run when money arrives.",
      ),
    ],
    mobile: [
      salary,
      step(
        "salary-payday",
        "Expected payday",
        "Choose the day you normally get paid. Your rules run when money arrives.",
      ),
    ],
  },
} satisfies Record<string, { desktop: Step[]; mobile: Step[] }>;

export type GuideName = keyof typeof guides;
