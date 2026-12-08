import type { Metadata } from "next";
import { Arimo, Inter, Poppins } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const arimo = Arimo({ subsets: ["latin"], variable: "--font-arimo-face", display: "swap" });
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-poppins-face",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "PaySplit", template: "%s | PaySplit" },
  description: "Your salary, split automatically into savings and the people you support.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-NG" className={`${inter.variable} ${arimo.variable} ${poppins.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
