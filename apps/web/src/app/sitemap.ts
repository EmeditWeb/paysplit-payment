import type { MetadataRoute } from "next";
import { publicHomepage } from "./site-metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  return publicHomepage ? [{ url: publicHomepage }] : [];
}
