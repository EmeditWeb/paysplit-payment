import type { MetadataRoute } from "next";
import { publicHomepage } from "./site-metadata";

export default function robots(): MetadataRoute.Robots {
  if (!publicHomepage) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/" }, sitemap: new URL("sitemap.xml", publicHomepage).href };
}
