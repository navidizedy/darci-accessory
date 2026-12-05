import type { MetadataRoute } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { articles, categories, products } from "@/db/schema";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const staticPages: MetadataRoute.Sitemap = ["", "/shop", "/articles", "/about", "/contact", "/terms", "/privacy"].map((p) => ({ url: `${base}${p}` }));
  try {
    const [prods, cats, arts] = await Promise.all([
      db.select({ slug: products.slug, at: products.createdAt }).from(products).limit(5000),
      db.select({ slug: categories.slug }).from(categories).limit(500),
      db.select({ slug: articles.slug, at: articles.createdAt }).from(articles).where(eq(articles.isPublished, true)).limit(2000),
    ]);
    return [
      ...staticPages,
      ...cats.map((c) => ({ url: `${base}/shop/${encodeURIComponent(c.slug)}` })),
      ...prods.map((p) => ({ url: `${base}/product/${encodeURIComponent(p.slug)}`, lastModified: p.at })),
      ...arts.map((a) => ({ url: `${base}/article/${encodeURIComponent(a.slug)}`, lastModified: a.at })),
    ];
  } catch {
    return staticPages;
  }
}
