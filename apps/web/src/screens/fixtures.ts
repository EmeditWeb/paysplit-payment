import type { CursorPage, Money, StatusTone } from "@paysplit/ui";

export type Transaction = {
  id: string;
  reference: string;
  destination: string;
  category: string;
  createdAt: string;
  money: Money;
  status: "successful" | "pending" | "failed" | "retrying";
  destinationType: "wallet" | "beneficiary" | "salary" | "transfer";
  /** Why it failed, when it did. */
  reason?: string | null;
};
export type Wallet = {
  id: string;
  name: string;
  category: string;
  balance: Money;
  target: Money;
  basisPoints: number;
  createdAt: string;
  tone: "blue" | "green" | "purple";
  /** Everything splits have put in, and everything moved back to the salary account. */
  received?: Money;
  movedBack?: Money;
};
export type Beneficiary = {
  id: string;
  name: string;
  bankName: string;
  accountNumber: string;
  category: string;
  createdAt: string;
  /** null until an active rule pays this beneficiary. */
  nextSplitAt: string | null;
  active: boolean;
  narrative: string;
};
export type SplitRule = {
  id: string;
  name: string;
  destination: string;
  allocation: { money: Money } | { basisPoints: number };
  status: "draft" | "active" | "paused";
  createdAt: string;
  priority: number;
  allocated: Money;
  condition: string;
  mode: string;
};
export type CashPeriod = { label: string; month?: string; wallet: Money; beneficiary: Money };
export type Account = { accountNumber: string; name: string; bankName: string; status: "active" | "pending" };
export const asMoney = (amountMinor: number): Money => ({ amountMinor, currency: "NGN" });
export const page = <T>(data: T[], nextCursor: string | null = null): CursorPage<T> => ({ data, nextCursor });
export const date = "2025-12-25T13:00:00Z";
export const profile = {
  firstName: "Paul",
  lastName: "Clarke",
  email: "paul.clarke@example.com",
  phoneNumber: "+234 803 456 7890",
  createdAt: "2024-01-15T10:00:00Z",
  employerName: "Talent Nation",
  payday: 28,
  monthlySalary: asMoney(85000000),
};
export const salaryAccount: Account = {
  accountNumber: "1029384756",
  name: "Paul Clarke",
  bankName: "Providus Bank / PaySplit",
  status: "active",
};
export const wallets: Wallet[] = [
  {
    id: "c249fcdd-745c-4dff-98d9-9ad962cea618",
    name: "Dec Trip Fund",
    category: "Vacation",
    balance: asMoney(22000000),
    target: asMoney(150000000),
    basisPoints: 1467,
    createdAt: "2025-11-21T11:00:00Z",
    tone: "blue",
  },
  {
    id: "b2b797e5-6da9-44c7-848c-9cbbac78478c",
    name: "Emergency Buffer",
    category: "Emergency",
    balance: asMoney(37500000),
    target: asMoney(50000000),
    basisPoints: 7500,
    createdAt: "2025-11-21T11:00:00Z",
    tone: "green",
  },
  {
    id: "937cfeba-fb18-4086-9011-2b4eeed03b8e",
    name: "Wealth Pocket",
    category: "Investment",
    balance: asMoney(45000000),
    target: asMoney(50000000),
    basisPoints: 9000,
    createdAt: "2025-11-21T11:00:00Z",
    tone: "purple",
  },
];
export const beneficiaries: Beneficiary[] = [
  {
    id: "bd4a36f9-1c7b-465d-86fa-ca6017918410",
    name: "Funke Adebayo",
    bankName: "Zenith Bank PLC",
    accountNumber: "1029384857",
    category: "Food & Drinks",
    createdAt: date,
    nextSplitAt: "2025-12-28T10:00:00Z",
    active: true,
    narrative: "Family support",
  },
  {
    id: "7309b2dc-1842-4e92-93bf-28481cacef59",
    name: "Glory Adebayo",
    bankName: "Access Bank",
    accountNumber: "1029388417",
    category: "Family Support",
    createdAt: date,
    nextSplitAt: "2025-12-28T10:00:00Z",
    active: false,
    narrative: "Monthly support",
  },
];
export const transactions: Transaction[] = [
  {
    id: "fe45b78c-b425-4be7-8753-37047874c16c",
    reference: "PAY-20251025-9901",
    destination: "Dec Trip Fund Wallet",
    category: "Savings",
    createdAt: "2025-11-21T11:00:00Z",
    money: asMoney(-4750000),
    status: "successful",
    destinationType: "wallet",
  },
  {
    id: "0ad46044-f5a7-45c1-9654-4bcbeb464e5d",
    reference: "PAY-20251025-9902",
    destination: "Transfer to Funke Adebayo",
    category: "Food & Drinks",
    createdAt: "2025-11-22T10:00:00Z",
    money: asMoney(-15000000),
    status: "pending",
    destinationType: "beneficiary",
  },
  {
    id: "78de67d5-0848-491b-9851-e255f0df2c43",
    reference: "PAY-20251025-9903",
    destination: "Transfer to Glory Adebayo",
    category: "Family Support",
    createdAt: "2025-11-24T11:00:00Z",
    money: asMoney(-2500000),
    status: "failed",
    destinationType: "beneficiary",
  },
  {
    id: "d84f43e9-4706-425d-875a-b0d9bdaf538e",
    reference: "PAY-20251025-9904",
    destination: "Emergency Buffer Wallet",
    category: "Emergency",
    createdAt: "2025-11-27T11:00:00Z",
    money: asMoney(-13500000),
    status: "retrying",
    destinationType: "wallet",
  },
  {
    id: "c6748f95-dc25-4056-aef7-7470b3ed122e",
    reference: "PAY-20251025-9905",
    destination: "Transfer from Talent Nation",
    category: "Salary",
    createdAt: "2025-11-29T11:00:00Z",
    money: asMoney(85000000),
    status: "successful",
    destinationType: "salary",
  },
];
export const transactionTones: Record<Transaction["status"], StatusTone> = {
  successful: "success",
  pending: "pending",
  failed: "danger",
  retrying: "info",
};
export const splitRules: SplitRule[] = [
  {
    id: "2ae94a6b-8dfe-4aae-814b-560a27090360",
    name: "Mother’s Monthly Allowance",
    destination: "Funke Adebayo (Zenith Bank)",
    allocation: { money: asMoney(5000000) },
    status: "active",
    createdAt: date,
    priority: 1,
    allocated: asMoney(5000000),
    condition: "Every eligible inflow",
    mode: "Monthly target",
  },
  {
    id: "517adf6e-70bd-4d1b-a562-48c8105ed317",
    name: "Freelance Tax Allocation",
    destination: "Tax & Compliance Reserve",
    allocation: { basisPoints: 1500 },
    status: "paused",
    createdAt: date,
    priority: 2,
    allocated: asMoney(3750000),
    condition: "Upwork Global Inc",
    mode: "As money arrives",
  },
  {
    id: "59096abd-0989-4afb-87f2-4b21d2ce87d1",
    name: "Emergency Fund",
    destination: "Emergency Buffer",
    allocation: { basisPoints: 1000 },
    status: "active",
    createdAt: date,
    priority: 3,
    allocated: asMoney(4500000),
    condition: "Every eligible inflow",
    mode: "As money arrives",
  },
];
export const cashFlow: CashPeriod[] = [
  ["Jun 25", 38, 26],
  ["Jul 25", 36, 34],
  ["Aug 25", 65, 28],
  ["Sep 25", 42, 48],
  ["Oct 25", 72, 33],
  ["Nov 25", 81, 56],
  ["Dec 25", 92, 42],
  ["Jan 26", 62, 25],
  ["Feb 26", 76, 48],
].map(([label, wallet, beneficiary]) => ({
  label: String(label),
  month: new Date(`${String(label).slice(0, 3)} 1, 20${String(label).slice(-2)} 00:00 UTC`).toISOString(),
  wallet: asMoney(Number(wallet) * 100000),
  beneficiary: asMoney(Number(beneficiary) * 100000),
}));
