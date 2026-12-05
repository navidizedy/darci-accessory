import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { articles } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ArticleForm } from "@/components/admin/Forms2";
import { deleteArticle } from "@/app/actions/admin2";
import { formatDate, toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "مقالات مجله" };

export default async function AdminArticles() {
  await requireAdmin();
  const rows = await db.select().from(articles).orderBy(desc(articles.createdAt)).limit(200);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">مقالات مجله</h1>
        <p className="mt-1 text-sm text-ash">{toFa(rows.length)} مقاله</p>
      </div>
      <Card title="مقاله جدید"><ArticleForm /></Card>
      <div className="space-y-3">
        {rows.length === 0 && <p className="py-10 text-center text-sm text-ash">هنوز مقاله‌ای ثبت نشده است. با فرم بالا اولین مقاله را بنویسید.</p>}
        {rows.map((a) => (
          <Card key={a.id}>
            <details>
              <summary className="flex cursor-pointer list-none items-center gap-4 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {a.image ? <img src={a.image} alt="" className="h-14 w-20 bg-linen object-cover" /> : <div className="h-14 w-20 bg-linen" />}
                <div className="flex-1"><p className="font-medium">{a.title}</p><p className="text-xs text-mist">{a.category || "بدون دسته"} · {formatDate(a.createdAt)} · {toFa(a.views)} بازدید · {a.isPublished ? "منتشر شده" : "پیش‌نویس"}</p></div>
                <span className="text-xs text-ash">ویرایش</span>
              </summary>
              <div className="border-t border-bone">
                <ArticleForm article={a} />
                <form action={deleteArticle} className="border-t border-bone px-5 py-3"><input type="hidden" name="id" value={a.id} /><ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این مقاله حذف شود؟" className="text-xs text-red-600 hover:underline">حذف مقاله</ConfirmButton></form>
              </div>
            </details>
          </Card>
        ))}
      </div>
    </div>
  );
}
