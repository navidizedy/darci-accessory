/** آدرس اصلی سایت (SITE_URL در .env، مثلاً https://example.ir) برای sitemap و متادیتا */
export function siteUrl(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}
