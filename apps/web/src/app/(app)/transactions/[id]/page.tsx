import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Transaction Receipt",
  description: "View the amount, destination, and reference for a transaction.",
};

// No transactions or wallets are stored until the PaySplit API ships, so every id is unknown.
export default function Page() {
  notFound();
}
