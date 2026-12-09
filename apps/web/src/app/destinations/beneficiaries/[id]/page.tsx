import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { beneficiaries } from "@/screens/fixtures";
import { DestinationsPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export const metadata: Metadata = {
  title: "Beneficiary Details",
  description: "View beneficiary account information and transfer history.",
};

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!beneficiaries.some((item) => item.id === id)) notFound();
  return (
    <DestinationsPreview
      id={id}
      status={status(query)}
      initialTab="beneficiaries"
      initialDialog={query.action === "edit" ? "edit" : null}
    />
  );
}
