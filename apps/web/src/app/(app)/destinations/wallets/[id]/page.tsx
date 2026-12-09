import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Wallet Details",
  description: "View wallet balances, savings progress, and related transactions.",
};

// No transactions or wallets are stored until the PaySplit API ships, so every id is unknown.
export default function Page() {
  notFound();
}
