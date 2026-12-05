import Link from "next/link";
import type { Metadata } from "next";
import { Card, ParamSelect, SearchInput } from "@/components/admin/AdminUI";
import { Kpi, KpiGrid } from "@/components/admin/ReportUI";
import { StockAdjustForm } from "@/components/admin/Forms3";
import { Pagination } from "@/components/Pagination";
import { formatPrice, isAvailable, toFa } from "@/lib/format";
import { getCategories, listProducts } from "@/lib/queries";
import { stockStats } from "@/lib/report";
import { LOW_STOCK } from "@/lib/stock";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "انبار" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function InventoryPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [st, cats, res] = await Promise.all([
    stockStats(),
    getCategories(),
    listProducts({
      admin: true,
      q: one(sp.q),
      categoryId: Number(one(sp.cat)) || undefined,
      status: one(sp.status),
      sort: one(sp.sort) ?? "stock_asc",
      page: Number(one(sp.page)) || 1,
      pageSize: 15,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light">انبار</h1>
          <p className="mt-1 text-sm text-ash">موجودی کالاها، ورود و خروج کالا و دفتر گردش انبار</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/inventory/movements" className="btn btn-outline btn-sm">دفتر گردش انبار</Link>
          <Link href="/admin/reports/export?type=inventory" prefetch={false} className="btn btn-outline btn-sm">خروجی اکسل</Link>
        </div>
      </div>

      <KpiGrid>
        <Kpi label="تعداد کل کالا در انبار" value={toFa(st.units)} sub={`${toFa(st.products)} محصول`} />
        <Kpi label="ارزش موجودی (قیمت فروش، تومان)" value={formatPrice(st.saleValue)} sub={`قیمت خرید: ${formatPrice(st.costValue)}`} />
        <Kpi label={`کم‌موجودی (${toFa(LOW_STOCK)} عدد یا کمتر)`} value={toFa(st.low)} tone={st.low ? "amber" : undefined} sub={<Link href="/admin/inventory?status=low" className="underline">مشاهده فهرست</Link>} />
        <Kpi label="ناموجود" value={toFa(st.out)} tone={st.out ? "red" : undefined} sub={<Link href="/admin/inventory?status=out" className="underline">مشاهده فهرست</Link>} />
      </KpiGrid>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="جستجوی نام یا کد محصول…" />
        <ParamSelect param="cat" label="همه دسته‌ها" options={cats.map((c) => ({ value: String(c.id), label: c.name }))} />
        <ParamSelect param="status" label="همه وضعیت‌ها" options={[{ value: "available", label: "موجود" }, { value: "low", label: "کم‌موجودی" }, { value: "out", label: "ناموجود" }]} />
        <ParamSelect param="sort" label="کمترین موجودی" options={[{ value: "name", label: "نام (الفبا)" }, { value: "newest", label: "جدیدترین" }, { value: "bestselling", label: "پرفروش‌ترین" }]} />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="admin-table adm-roomy w-full">
            <thead>
              <tr><th>محصول</th><th>موجودی (عدد)</th><th>قیمت خرید (تومان)</th><th>ارزش (تومان)</th><th>وضعیت</th><th>تغییر موجودی</th></tr>
            </thead>
            <tbody>
              {res.items.map((p) => {
                const price = p.salePrice ?? p.price;
                return (
                  <tr key={p.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.images[0]} alt="" className="h-12 w-10 bg-linen object-cover" />
                        <div>
                          <Link href={`/admin/inventory/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                          <p className="text-xs text-mist">{p.sku || "—"}{p.categoryName ? ` · ${p.categoryName}` : ""}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`inline-block min-w-10 px-2 py-1 text-center text-sm ${p.stock === 0 ? "bg-red-50 text-red-700" : p.stock <= LOW_STOCK ? "bg-amber-50 text-amber-800" : "bg-linen"}`}>{toFa(p.stock)}</span>
                    </td>
                    <td className="tabular-nums text-ash">{p.costPrice ? formatPrice(p.costPrice) : "—"}</td>
                    <td className="tabular-nums">{formatPrice(price * p.stock)}</td>
                    <td className={`text-xs ${isAvailable(p) ? "text-emerald-700" : "text-red-600"}`}>{p.stock <= 0 ? "ناموجود" : isAvailable(p) ? (p.stock <= LOW_STOCK ? "کم‌موجودی" : "موجود") : "مخفی"}</td>
                    <td><StockAdjustForm productId={p.id} compact /></td>
                  </tr>
                );
              })}
              {res.items.length === 0 && <tr><td colSpan={6} className="py-14 text-center text-ash">محصولی پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination basePath="/admin/inventory" params={sp} page={res.page} pageCount={res.pageCount} variant="admin" />
    </div>
  );
}
