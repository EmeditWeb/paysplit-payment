import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Arimo, Inter, Poppins } from "next/font/google";
import type { ReactNode } from "react";
import { CompletionSoundReady } from "@/screens/completion-sound";
import { themeBootScript } from "@/screens/theme-preference";
import { landingDescription, metadataOrigin } from "./site-metadata";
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
  description: landingDescription,
  applicationName: "PaySplit",
  metadataBase: metadataOrigin,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en-NG"
      className={`${inter.variable} ${arimo.variable} ${poppins.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script>{themeBootScript}</script>
      </head>
      <body className="font-sans antialiased">
        <CompletionSoundReady />
        <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up">
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
