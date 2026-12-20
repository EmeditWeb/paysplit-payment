import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LandingScreen from "@/screens/landing";
import { LandingAlternate } from "@/screens/landing-alternate";
import { MobileWelcome } from "@/screens/mobile-welcome";
import { PublicFooter } from "@/screens/public-site";
import type { Query } from "@/screens/route-values";
import { LandingStructuredData } from "./landing-seo";
import {
  landingDescription,
  landingTitle,
  productionOrigin,
  publicHomepage,
  shareImage,
} from "./site-metadata";

type PageProps = { searchParams: Promise<Query> };

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const alternate = (await searchParams).variant === "cards";
  const canonical = productionOrigin?.href;
  const index = Boolean(publicHomepage) && !alternate;
  return {
    title: { absolute: landingTitle },
    description: landingDescription,
    robots: { index, follow: index },
    ...(canonical ? { alternates: { canonical } } : {}),
    openGraph: {
      type: "website",
      siteName: "PaySplit",
      locale: "en_NG",
      title: landingTitle,
      description: landingDescription,
      images: [shareImage],
      ...(canonical ? { url: canonical } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: landingTitle,
      description: landingDescription,
      images: [shareImage],
    },
  };
}

export default async function Page({ searchParams }: PageProps) {
  // The marketing page is for visitors; someone with a session goes straight back to their account.
  if ((await auth()).userId) redirect("/dashboard");
  const alternate = (await searchParams).variant === "cards";
  return (
    <div className="contents" data-paysplit-fixed-theme>
      <MobileWelcome />
      <div className="hidden md:contents">
        {alternate ? (
          <LandingAlternate />
        ) : (
          <>
            <LandingStructuredData />
            <LandingScreen />
          </>
        )}
        <PublicFooter landing />
      </div>
    </div>
  );
}
