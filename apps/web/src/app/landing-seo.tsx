import { landingDescription, productionOrigin, shareImage } from "./site-metadata";

export function LandingStructuredData() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "PaySplit",
    description: landingDescription,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    inLanguage: "en-NG",
    ...(productionOrigin
      ? { url: productionOrigin.href, image: new URL(shareImage.url, productionOrigin).href }
      : {}),
  };
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: The JSON-LD serializer escapes less-than signs.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
    />
  );
}
