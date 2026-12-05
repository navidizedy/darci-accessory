import Link from "next/link";
import type { Metadata } from "next";
import { ArticleCard } from "@/components/ArticleCard";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CatChips } from "@/components/CatChips";
import { VPagination } from "@/components/VPagination";
import { getArticleCategories, getSettings, listArticles } from "@/lib/queries";
import { cleanLine } from "@/lib/validation";
import { toFa, toEn } from "@/lib/format";

export const metadata: Metadata = { title: "مجله", description: "مقاله‌ها و راهنمای خرید ساعت و اکسسوری" };

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<{ cat?: string; page?: string; q?: string }> }) {
  const sp = await searchParams;
  const category = cleanLine(sp.cat, 60);
  const q = cleanLine(sp.q, 60);
  const page = parseInt(toEn(sp.page ?? "1"), 10) || 1;
  const [res, cats, settings] = await Promise.all([
    listArticles({ category: category || undefined, q: q || undefined, page, pageSize: 12 }),
    getArticleCategories(),
    getSettings(),
  ]);
  const qs = (c: string) => {
    const p = new URLSearchParams();
    if (c) p.set("cat", c);
    if (q) p.set("q", q);
    const s = p.toString();
    return s ? `/articles?${s}` : "/articles";
  };
  const params: Record<string, string> = {};
  if (category) params.cat = category;
  if (q) params.q = q;
  return (
    <div className="v-wrap v-shop">
      <Breadcrumbs items={[{ label: "مجله" }]} />
      <div className="v-head" style={{ marginTop: 22 }}>
        <div><span className="v-eyebrow">{toFa(res.total)} نوشته</span><h1 className="v-shoptitle" style={{ margin: 0 }}>مجله {settings.shopName}</h1></div>
      </div>
      <form className="v-sform" action="/articles" method="get" role="search">
        {category && <input type="hidden" name="cat" value={category} />}
        <div className="v-ls">
          <input className="v-in" name="q" defaultValue={q} maxLength={60} autoComplete="off" placeholder="جستجو در مقاله‌ها…" aria-label="جستجو در مجله" />
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        </div>
        <button className="v-btn" type="submit">جستجو</button>
      </form>
      <CatChips items={[{ href: qs(""), label: "همه", on: !category }, ...cats.map((c) => ({ href: qs(c), label: c, on: category === c }))]} />
      {res.items.length === 0 ? (
        <div className="v-empty"><p>{q || category ? "نوشته‌ای با این مشخصات پیدا نشد." : "هنوز مقاله‌ای منتشر نشده است."}</p>{(q || category) && <Link href="/articles" className="v-btn ghost sm">مشاهده همه مقاله‌ها</Link>}</div>
      ) : (
        <div className="v-agrid">{res.items.map((a) => <ArticleCard key={a.id} a={a} meta />)}</div>
      )}
      <VPagination page={res.page} pageCount={res.pageCount} params={params} base="/articles" />
    </div>
  );
}
