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
  avatarUrl: string | null;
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
