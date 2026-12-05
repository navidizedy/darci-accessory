import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { banners } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { BannerForm, PLACEMENTS } from "@/components/admin/Forms2";
import { deleteBanner } from "@/app/actions/admin2";
import { toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "اسلایدر و بنرها" };

export default async function AdminBanners() {
  await requireAdmin();
  const rows = await db.select().from(banners).orderBy(asc(banners.placement), asc(banners.sortOrder), asc(banners.id));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">اسلایدر و بنرها</h1>
        <p className="mt-1 text-sm text-ash">{toFa(rows.length)} بنر؛ اسلایدر بالای صفحه نخست و دو بلوک «دست‌ها» که با اسکرول از دو طرف وارد می‌شوند (هر بلوک ۲ تصویر اول را نشان می‌دهد).</p>
      </div>
      <Card title="بنر جدید"><BannerForm /></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {rows.length === 0 && <p className="py-10 text-center text-sm text-ash lg:col-span-2">هنوز بنری ثبت نشده است؛ صفحه‌ی اصلی بدون اسلایدر نمایش داده می‌شود.</p>}
        {rows.map((b) => (
          <Card key={b.id}>
            <details>
              <summary className="flex cursor-pointer list-none items-center gap-4 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.image} alt="" className="h-14 w-24 bg-linen object-cover" />
                <div className="flex-1"><p className="text-sm font-medium">{PLACEMENTS[b.placement]}</p><p className="text-xs text-mist">ترتیب {toFa(b.sortOrder)} · {b.isActive ? "فعال" : "غیرفعال"}</p></div>
                <span className="text-xs text-ash">ویرایش</span>
              </summary>
              <div className="border-t border-bone">
                <BannerForm banner={b} />
                <form action={deleteBanner} className="border-t border-bone px-5 py-3"><input type="hidden" name="id" value={b.id} /><ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این بنر حذف شود؟" className="text-xs text-red-600 hover:underline">حذف بنر</ConfirmButton></form>
              </div>
            </details>
          </Card>
        ))}
      </div>
    </div>
  );
}
