import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { getCategories } from "@/lib/queries";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CategoryForm } from "@/components/admin/Forms";
import { deleteCategory } from "@/app/actions/admin";
import { toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "دسته‌بندی‌ها" };

export default async function AdminCategories() {
  await requireAdmin();
  const counts = await getCategories();
  const rows = await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">دسته‌بندی‌ها</h1>
        <p className="mt-1 text-sm text-ash">{toFa(rows.length)} دسته‌بندی</p>
      </div>
      <Card title="دسته‌بندی جدید"><CategoryForm /></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {rows.length === 0 && <p className="py-10 text-center text-sm text-ash lg:col-span-2">هنوز دسته‌بندی‌ای ثبت نشده است. ابتدا یک دسته‌بندی بسازید، سپس محصول اضافه کنید.</p>}
        {rows.map((c) => (
          <Card key={c.id} className="min-w-0">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-4 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.image ? <img src={c.image} alt="" className="h-14 w-14 shrink-0 bg-linen object-cover" /> : <div className="h-14 w-14 shrink-0 bg-linen" />}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 py-0.5 font-medium leading-7">
                    <span className="break-words">{c.name}</span>
                    {c.showOnHome && <span className="whitespace-nowrap bg-linen px-2 py-0.5 text-[11px] font-normal leading-5 text-ash">نمایش در صفحه اصلی</span>}
                  </p>
                  <p className="text-xs leading-6 text-mist">{toFa(counts.find((x) => x.id === c.id)?.productCount ?? 0)} محصول · ترتیب {toFa(c.sortOrder)}</p>
                </div>
                <span className="shrink-0 whitespace-nowrap text-xs text-ash group-open:hidden">ویرایش</span>
                <span className="hidden shrink-0 whitespace-nowrap text-xs text-ash group-open:inline">بستن</span>
              </summary>
              <div className="border-t border-bone">
                <CategoryForm category={c} />
                <form action={deleteCategory} className="border-t border-bone px-5 py-3">
                  <input type="hidden" name="id" value={c.id} />
                  <ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="دسته‌بندی حذف شود؟ محصولات آن بدون دسته می‌شوند." className="text-xs text-red-600 hover:underline">حذف دسته‌بندی</ConfirmButton>
                </form>
              </div>
            </details>
          </Card>
        ))}
      </div>
    </div>
  );
}
