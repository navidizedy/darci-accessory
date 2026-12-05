import Link from "next/link";
import type { Metadata } from "next";
import { getCategories, getProductCategories, listProducts } from "@/lib/queries";
import { Card, ParamSelect, SearchInput } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Pagination } from "@/components/Pagination";
import { deleteProduct, quickStock, toggleProduct } from "@/app/actions/admin";
import { IconEdit, IconPlus, IconTrash } from "@/components/Icons";
import { formatPrice, isAvailable, toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "محصولات" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AdminProducts({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [cats, res] = await Promise.all([
    getCategories(),
    listProducts({
      admin: true,
      q: one(sp.q),
      categoryId: Number(one(sp.cat)) || undefined,
      status: one(sp.status),
      sort: one(sp.sort) ?? "newest",
      page: Number(one(sp.page)) || 1,
      pageSize: 10,
    }),
  ]);

  const catMap = await getProductCategories(res.items.map((p) => p.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light">محصولات</h1>
          <p className="mt-1 text-sm text-ash">{toFa(res.total)} محصول</p>
        </div>
        <Link href="/admin/products/new" className="btn btn-sm"><IconPlus width={16} height={16} /> محصول جدید</Link>
      </div>

      {one(sp.saved) && <p className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">محصول با موفقیت ذخیره شد.</p>}

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="جستجوی نام، کد یا جنس…" />
        <ParamSelect param="cat" label="همه دسته‌ها" options={cats.map((c) => ({ value: String(c.id), label: c.name }))} />
        <ParamSelect
          param="status"
          label="همه وضعیت‌ها"
          options={[
            { value: "available", label: "موجود" },
            { value: "out", label: "ناموجود" },
            { value: "low", label: "کم‌موجودی" },
          ]}
        />
        <ParamSelect
          param="sort"
          label="جدیدترین"
          options={[
            { value: "oldest", label: "قدیمی‌ترین" },
            { value: "price_asc", label: "ارزان‌ترین" },
            { value: "price_desc", label: "گران‌ترین" },
            { value: "stock_asc", label: "کمترین موجودی" },
            { value: "bestselling", label: "پرفروش‌ترین" },
            { value: "name", label: "نام (الفبا)" },
          ]}
        />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="admin-table adm-roomy w-full">
            <thead>
              <tr><th>محصول</th><th>دسته</th><th>قیمت (تومان)</th><th>موجودی (عدد)</th><th>وضعیت</th><th>تعداد فروش</th><th /></tr>
            </thead>
            <tbody>
              {res.items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.images[0]} alt="" className="h-14 w-11 bg-linen object-cover" />
                      <div>
                        <Link href={`/admin/products/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                        <p className="text-xs text-mist">{p.sku}</p>
                      </div>
                    </div>
                  </td>
                  <td className="text-ash">{(catMap.get(p.id) ?? []).map((c) => c.name).join("، ") || p.categoryName || "—"}</td>
                  <td className="tabular-nums">
                    {p.salePrice ? (<><span className="font-medium">{formatPrice(p.salePrice)}</span> <span className="text-xs text-mist line-through">{formatPrice(p.price)}</span></>) : formatPrice(p.price)}
                  </td>
                  <td>
                    <form action={quickStock} className="flex items-center gap-1">
                      <input type="hidden" name="id" value={p.id} />
                      <input
                        name="stock"
                        defaultValue={p.stock}
                        inputMode="numeric"
                        maxLength={7}
                        aria-label="موجودی انبار"
                        className={`h-8 w-14 border text-center text-sm outline-none focus:border-ink ${p.stock === 0 ? "border-red-300 bg-red-50" : p.stock <= 5 ? "border-amber-300 bg-amber-50" : "border-bone"}`}
                      />
                      <button className="h-8 px-2 text-xs text-ash hover:text-ink" title="ثبت">✓</button>
                    </form>
                  </td>
                  <td>
                    <form action={toggleProduct} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={p.id} /><input type="hidden" name="field" value="isActive" />
                      <button
                        aria-label="تغییر وضعیت موجود/ناموجود"
                        disabled={!isAvailable(p) && p.stock <= 0}
                        title={!isAvailable(p) && p.stock <= 0 ? "برای موجود کردن، ابتدا موجودی انبار را افزایش دهید" : "تغییر وضعیت"}
                        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${isAvailable(p) ? "bg-ink" : "bg-bone"}`}
                      >
                        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${isAvailable(p) ? "end-0.5" : "end-[1.125rem]"}`} />
                      </button>
                      <span className={`text-xs ${isAvailable(p) ? "text-emerald-700" : "text-red-600"}`}>{isAvailable(p) ? "موجود" : "ناموجود"}</span>
                    </form>
                  </td>
                  <td className="text-ash">{toFa(p.soldCount)}</td>
                  <td>
                    <div className="flex items-center justify-end gap-1">
                      <Link href={`/admin/products/${p.id}`} className="p-2 text-ash hover:text-ink" aria-label="ویرایش"><IconEdit width={18} height={18} /></Link>
                      <form action={deleteProduct}>
                        <input type="hidden" name="id" value={p.id} />
                        <ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message={`محصول «${p.name}» حذف شود؟`} className="p-2 text-ash hover:text-red-600"><IconTrash width={18} height={18} /></ConfirmButton>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
              {res.items.length === 0 && <tr><td colSpan={7} className="py-14 text-center text-ash">محصولی پیدا نشد. اگر هنوز محصولی اضافه نکرده‌اید، از «محصول جدید» شروع کنید.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination basePath="/admin/products" params={sp} page={res.page} pageCount={res.pageCount} variant="admin" />
    </div>
  );
}
