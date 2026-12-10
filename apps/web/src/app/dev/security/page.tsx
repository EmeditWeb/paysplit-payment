import type { Metadata } from "next";
import { SecurityPreview } from "./security-preview";

export const metadata: Metadata = {
  title: "Security screen review",
  description: "Preview PaySplit security screens with sample data.",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { screen, view, state } = await searchParams;
  return (
    <SecurityPreview
      {...(typeof screen === "string" ? { screen } : {})}
      {...(typeof view === "string" ? { view } : {})}
      {...(typeof state === "string" ? { state } : {})}
    />
  );
}
