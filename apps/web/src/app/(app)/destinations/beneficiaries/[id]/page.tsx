import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Beneficiary Details",
  description: "View beneficiary account information and transfer history.",
};

// No beneficiaries are stored until the PaySplit API ships, so every id is unknown.
export default function Page() {
  notFound();
}
