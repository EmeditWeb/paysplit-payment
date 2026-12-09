export const landingTitle = "PaySplit | Automatic Salary Splitting";
export const landingDescription =
  "Split your salary automatically into savings wallets and bank accounts. Set rules once and PaySplit allocates your income on payday.";
export const shareImage = {
  url: "/seo/paysplit-social.png",
  width: 1200,
  height: 630,
  alt: "PaySplit: Split your salary automatically",
};

function siteOrigin(value: string | undefined): URL | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return new URL(url.origin);
  } catch {
    return undefined;
  }
}

const vercelProductionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const vercelHost = process.env.VERCEL_URL;
export const productionOrigin =
  siteOrigin(process.env.NEXT_PUBLIC_SITE_URL) ??
  siteOrigin(vercelProductionHost ? `https://${vercelProductionHost}` : undefined);
export const metadataOrigin =
  productionOrigin ??
  siteOrigin(vercelHost ? `https://${vercelHost}` : undefined) ??
  new URL("http://localhost:3000");
export const publicHomepage =
  process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview"
    ? productionOrigin?.href
    : undefined;
