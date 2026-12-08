import LandingScreen from "@/screens/landing";
import { LandingAlternate } from "@/screens/landing-alternate";
import type { Query } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return query.variant === "cards" ? <LandingAlternate /> : <LandingScreen />;
}
