import { notFound } from "next/navigation";
import { MobileReview } from "../mobile-review";

const reviewScreens = [
  "auth",
  "kyc",
  "setup",
  "dashboard",
  "history",
  "receipt",
  "destinations",
  "detail",
  "rules",
  "settings",
  "analytics",
];

export default async function MobileReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ screen: string }>;
  searchParams: Promise<{ variant?: string; state?: string }>;
}) {
  const [{ screen }, { variant, state }] = await Promise.all([params, searchParams]);
  if (!reviewScreens.includes(screen)) notFound();
  return <MobileReview screen={screen} variant={variant ?? ""} initialState={state ?? "default"} />;
}
