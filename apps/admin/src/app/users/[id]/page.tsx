import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { employees } from "@/screens/fixtures";
import { UserDetailPreview } from "@/screens/preview";
import { pick, type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "User Details",
  description: "Review an employee account, verification, and financial activity.",
};

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const user = employees.find((item) => item.id === id);
  if (!user) notFound();
  return (
    <UserDetailPreview
      user={user}
      status={status(query)}
      initial={pick(query, "tab", ["activity", "rules", "wallets", "beneficiaries", "details"], "activity")}
    />
  );
}
