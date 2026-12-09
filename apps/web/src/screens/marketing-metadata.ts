import type { Metadata } from "next";
import { publicHomepage, shareImage } from "@/app/site-metadata";

export function marketingMetadata(
  path: string,
  title: string,
  description: string,
  indexable = true,
): Metadata {
  const url = publicHomepage ? new URL(path, publicHomepage).href : undefined;
  const index = Boolean(url && indexable);
  return {
    title,
    description,
    robots: { index, follow: index },
    ...(url && indexable ? { alternates: { canonical: url } } : {}),
    openGraph: {
      title: `${title} | PaySplit`,
      description,
      siteName: "PaySplit",
      locale: "en_NG",
      images: [shareImage],
      ...(url && indexable ? { url } : {}),
    },
    twitter: { card: "summary_large_image", title: `${title} | PaySplit`, description, images: [shareImage] },
  };
}
