import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { articles } from "@/db/schema";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Prose } from "@/components/Prose";
import { decodeParam, formatDate, toFa } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await db.select().from(articles).where(and(eq(articles.slug, decodeParam(slug)), eq(articles.isPublished, true))).limit(1))[0];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await find((await params).slug);
  return a ? { title: a.title, description: a.excerpt, openGraph: a.image ? { images: [a.image] } : undefined } : { title: "مقاله پیدا نشد" };
}

export default async function ArticlePage({ params }: Props) {
  const a = await find((await params).slug);
  if (!a) notFound();
  await db.update(articles).set({ views: sql`${articles.views} + 1` }).where(eq(articles.id, a.id));
  return (
    <div className="v-wrap">
      <Breadcrumbs items={[{ label: "مجله", href: "/articles" }, { label: a.title }]} />
      <article className="v-artpage v-page">
        <h1 style={{ lineHeight: 1.7 }}>{a.title}</h1>
        <p style={{ color: "var(--c-muted)", fontSize: 13 }}>{a.category && `${a.category} · `}{formatDate(a.createdAt)} · {toFa(a.views + 1)} بازدید</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {a.image && <img className="cover" src={a.image} alt={a.title} />}
        <div style={{ marginTop: 16 }}><Prose text={a.content || a.excerpt} /></div>
      </article>
    </div>
  );
}
