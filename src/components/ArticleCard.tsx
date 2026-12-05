import Link from "next/link";
import { formatDate, toFa } from "@/lib/format";

type A = { slug: string; title: string; excerpt: string; image: string; views?: number; createdAt: Date | string };

/** کارت مقاله (سبک شیشه‌ای ورنا شاپ). meta=true در صفحهٔ مجله: تاریخ و بازدید هم نمایش داده می‌شود */
export function ArticleCard({ a, meta = false }: { a: A; meta?: boolean }) {
  return (
    <Link href={`/article/${encodeURIComponent(a.slug)}`} className="v-art">
      <span className="thumb">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {a.image ? <img src={a.image} alt={a.title} loading="lazy" /> : null}
      </span>
      <span className="body">
        <h3>{a.title}</h3>
        <p className="ex">{a.excerpt}</p>
        {meta && (
          <span className="meta"><span>{formatDate(new Date(a.createdAt))}</span>{a.views !== undefined && <span>{toFa(a.views)} بازدید</span>}</span>
        )}
        <span className="rd">
          ادامه مطلب
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 5l-7 7 7 7" /></svg>
        </span>
      </span>
    </Link>
  );
}
