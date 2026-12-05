import type { Metadata } from "next";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ClubLevelForm } from "@/components/admin/Forms2";
import { deleteClubLevel, saveClubTop } from "@/app/actions/admin2";
import { getClubLevels, getClubShowTop } from "@/lib/club";
import { formatPrice, toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "کلاب مشتریان" };

export default async function AdminClub() {
  await requireAdmin();
  const [levels, showTop] = await Promise.all([getClubLevels(true), getClubShowTop()]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">کلاب مشتریان</h1>
        <p className="mt-1 text-sm text-ash">
          لیگ‌ها بر اساس مجموع خرید پرداخت‌شده (سفارش‌های پرداخت‌شده و لغو‌نشده) تعیین می‌شوند و تخفیف هر لیگ به‌صورت خودکار روی سفارش‌های بعدی مشتری اعمال می‌شود.
        </p>
      </div>

      <Card title="نمایش جدول «۳۰ مشتری برتر»">
        <form action={saveClubTop} className="flex flex-wrap items-center gap-4 p-5">
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="show" value="1" defaultChecked={showTop} /> نمایش داده شود</label>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="show" value="0" defaultChecked={!showTop} /> مخفی باشد</label>
          <button className="btn btn-sm">ذخیره</button>
          <span className="text-xs text-ash">نام مشتری‌ها در این جدول به‌صورت کوتاه‌شده (مثلاً «محمد م.») نمایش داده می‌شود.</span>
        </form>
      </Card>

      <Card title="لیگ جدید"><ClubLevelForm /></Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {levels.map((l) => (
          <Card key={l.id}>
            <details>
              <summary className="flex cursor-pointer list-none items-center gap-4 p-4">
                <span className="h-9 w-9 rounded-full border border-bone" style={{ background: l.color }} />
                <div className="flex-1">
                  <p className="text-sm font-medium">{l.name} · {toFa(l.percent)}٪ تخفیف</p>
                  <p className="text-xs text-mist">از {formatPrice(l.minSpent)} تومان خرید · {l.isActive ? "فعال" : "غیرفعال"}</p>
                </div>
                <span className="text-xs text-ash">ویرایش</span>
              </summary>
              <div className="border-t border-bone">
                <ClubLevelForm level={l} />
                <form action={deleteClubLevel} className="border-t border-bone px-5 py-3">
                  <input type="hidden" name="id" value={l.id} />
                  <ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این لیگ حذف شود؟" className="text-xs text-red-600 hover:underline">حذف لیگ</ConfirmButton>
                </form>
              </div>
            </details>
          </Card>
        ))}
        {levels.length === 0 && <p className="py-10 text-center text-ash lg:col-span-2">لیگی تعریف نشده است؛ مشتریان تخفیف کلاب نخواهند داشت.</p>}
      </div>
    </div>
  );
}
