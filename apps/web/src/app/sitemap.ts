import type { MetadataRoute } from "next";
import { blogPosts } from "@/screens/blog-posts";
import { publicHomepage } from "./site-metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!publicHomepage) return [];
  const paths = ["/", "/about", "/blog", "/contact", ...blogPosts.map(({ slug }) => `/blog/${slug}`)];
  return paths.map((path) => ({ url: new URL(path, publicHomepage).href }));
}
