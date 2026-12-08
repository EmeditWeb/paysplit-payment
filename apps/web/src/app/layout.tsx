import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "PaySplit", template: "%s | PaySplit" },
  description: "Your salary, split automatically into savings and the people you support.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-NG" className={inter.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
