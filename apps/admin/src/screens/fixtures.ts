import type { Money } from "@paysplit/ui";

export type Employee = {
  id: string;
  name: string;
  email: string;
  country: string;
  createdAt: string;
  verification: "verified" | "pending" | "unverified";
  payday: number;
  salary: Money;
  paid: Money;
  salaryAccount: { bankName: string; lastFour: string } | null;
};
export type Activity = {
  id: string;
  reference: string;
  destination: string;
  category: string;
  createdAt: string;
  money: Money;
  status: "success" | "pending" | "failed";
};
export const ngn = (amountMinor: number): Money => ({ amountMinor, currency: "NGN" });
export const today = "2025-12-25T13:00:00Z";
export const employees: Employee[] = [
  {
    id: "9b70ebbc-8212-4a62-aaf3-10cbf2d821e3",
    name: "Samuel Osie",
    email: "samuelo@example.com",
    country: "Nigeria",
    createdAt: "2025-11-21T11:00:00Z",
    verification: "verified",
    payday: 28,
    salary: ngn(25000000),
    paid: ngn(285000000),
    salaryAccount: { bankName: "Providus Bank / PaySplit", lastFour: "6373" },
  },
  {
    id: "cc8ee295-b64b-41f1-ad51-df250f5b40f2",
    name: "Funke Adebayo",
    email: "funkea@example.com",
    country: "Nigeria",
    createdAt: "2025-11-22T11:00:00Z",
    verification: "pending",
    payday: 28,
    salary: ngn(45000000),
    paid: ngn(0),
    salaryAccount: null,
  },
  {
    id: "63550876-36cd-4fc8-9a4e-3045b99ae97b",
    name: "Glory Adebayo",
    email: "glorya@example.com",
    country: "Nigeria",
    createdAt: "2025-11-25T11:00:00Z",
    verification: "unverified",
    payday: 25,
    salary: ngn(42500000),
    paid: ngn(0),
    salaryAccount: null,
  },
];
export const activity: Activity[] = [
  {
    id: "21d68d92-93bd-46da-88d4-bbb22a9f500d",
    reference: "PAY-20251025-9901",
    destination: "Dec Trip Fund Wallet",
    category: "Savings",
    money: ngn(-4750000),
    createdAt: today,
    status: "success",
  },
  {
    id: "2962f061-609e-49ab-9636-f92c95a5fe48",
    reference: "pay-sal-8374",
    destination: "Samuel Osie",
    category: "Salary",
    money: ngn(25000000),
    createdAt: today,
    status: "success",
  },
  {
    id: "ee855e56-6499-4b46-9bac-9b5c970ac1e6",
    reference: "PAY-20251025-9903",
    destination: "Emergency Buffer",
    category: "Emergency",
    money: ngn(-12500000),
    createdAt: today,
    status: "pending",
  },
];
export const walletSummary = [
  { name: "Dec Trip Fund", category: "Vacation", money: ngn(22000000), basisPoints: 3000 },
  { name: "Emergency Buffer", category: "Emergency", money: ngn(37500000), basisPoints: 7500 },
  { name: "Wealth Pocket", category: "Investment", money: ngn(45000000), basisPoints: 9000 },
];
export const adminRules = [
  {
    id: "619c9920-7e3f-4ea4-bfa8-10bfb54fff03",
    name: "Mother’s Monthly Allowance",
    method: { money: ngn(5000000) },
    allocated: ngn(5000000),
    createdAt: today,
  },
  {
    id: "79d2aac3-027c-48d3-9383-22cdedc3035b",
    name: "Freelance Tax Allocation",
    method: { basisPoints: 1500 },
    allocated: ngn(3750000),
    createdAt: today,
  },
  {
    id: "c319215a-5e18-429b-b3e2-a53495d0e91c",
    name: "Emergency Fund",
    method: { basisPoints: 1000 },
    allocated: ngn(4500000),
    createdAt: today,
  },
];
