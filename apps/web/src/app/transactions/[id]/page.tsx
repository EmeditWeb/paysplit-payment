import { notFound } from "next/navigation";
import { transactions } from "@/screens/fixtures";
import { LedgerPreview } from "@/screens/previews";
import { type Query, status } from "@/screens/route-values";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!transactions.some((item) => item.id === id)) notFound();
  return <LedgerPreview id={id} status={status(query)} />;
}
