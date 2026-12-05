import Link from "next/link";
import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { coupons, type Coupon } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CouponForm } from "@/components/admin/Forms";
import { deleteCoupon, toggleCoupon } from "@/app/actions/admin";
import { formatDate, formatPrice, toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "کدهای تخفیف" };
export const dynamic = "force-dynamic";

/** وضعیت لحظه‌ای کد برای نمایش به مدیر */
function stateOf(c: Coupon): [string, string] {
  const now = Date.now();
  if (!c.isActive) return ["غیرفعال", "text-ash"];
  if (c.expiresAt && c.expiresAt.getTime() < now) return ["منقضی‌شده", "text-red-600"];
  if (c.startsAt && c.startsAt.getTime() > now) return ["زمان‌بندی‌شده", "text-blue-700"];
  if (c.maxUses !== null && c.usedCount >= c.maxUses) return ["تکمیل‌شده", "text-amber-700"];
  return ["فعال", "text-emerald-700"];
}

export default async function AdminCoupons() {
  await requireAdmin();
  const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">کدهای تخفیف</h1>
        <p className="mt-1 text-sm text-ash">{toFa(rows.length)} کد</p>
      </div>
      <Card title="ساخت کد جدید"><CouponForm /></Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>کد</th><th>تخفیف</th><th>شرایط</th><th>تعداد استفاده</th><th>اعتبار</th><th>وضعیت</th><th>فعال</th><th /></tr></thead>
            <tbody>
              {rows.map((c) => {
                const [label, tone] = stateOf(c);
                return (
                  <tr key={c.id}>
                    <td>
                      <span className="block font-medium tracking-widest" dir="ltr" style={{ textAlign: "right" }}>{c.code}</span>
                      {c.description && <span className="block text-xs text-mist">{c.description}</span>}
                    </td>
                    <td>
                      {c.type === "percent" ? `${toFa(c.value)}٪` : `${formatPrice(c.value)} تومان`}
                      {c.type === "percent" && c.maxDiscount ? <span className="block text-xs text-mist">حداکثر {formatPrice(c.maxDiscount)} تومان</span> : null}
                    </td>
                    <td className="text-xs leading-6 text-ash">
                      <span className="block">حداقل مبلغ: {c.minOrder ? `${formatPrice(c.minOrder)} تومان` : "ندارد"}</span>
                      {c.excludeDiscounted && <span className="block">بدون کالاهای تخفیف‌دار</span>}
                      {c.firstOrderOnly && <span className="block">فقط اولین خرید</span>}
                    </td>
                    <td className="text-xs text-ash">
                      <span className="block text-sm">{toFa(c.usedCount)} بار{c.maxUses ? ` از ${toFa(c.maxUses)} مجاز` : ""}</span>
                      <span className="block">هر کاربر: {toFa(c.perUserLimit)} بار</span>
                    </td>
                    <td className="text-xs leading-6 text-ash">
                      <span className="block">{c.startsAt ? `از ${formatDate(c.startsAt)}` : "از همین الان"}</span>
                      <span className="block">{c.expiresAt ? `تا ${formatDate(c.expiresAt)}` : "بدون انقضا"}</span>
                    </td>
                    <td className={`text-xs ${tone}`}>{label}</td>
                    <td>
                      <form action={toggleCoupon}>
                        <input type="hidden" name="id" value={c.id} />
                        <button aria-label="تغییر وضعیت" className={`relative h-5 w-9 rounded-full transition-colors ${c.isActive ? "bg-ink" : "bg-bone"}`}>
                          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${c.isActive ? "end-0.5" : "end-[1.125rem]"}`} />
                        </button>
                      </form>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-3">
                        <Link href={`/admin/coupons/${c.id}`} className="text-xs underline hover:text-ink">ویرایش</Link>
                        <form action={deleteCoupon}>
                          <input type="hidden" name="id" value={c.id} />
                          <ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این کد حذف شود؟" className="text-xs text-red-600 hover:underline">حذف</ConfirmButton>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={8} className="py-12 text-center text-ash">کدی ثبت نشده است.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
