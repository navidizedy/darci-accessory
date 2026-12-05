import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, count, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { categories, products, stockNotifications } from "@/db/schema";
import { toFa } from "@/lib/format";
import { getProductCategories } from "@/lib/queries";
import { ProductForm } from "@/components/admin/ProductForm";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "ویرایش محصول" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const cats = await db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(categories.sortOrder);
  if (id === "new")
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-light">محصول جدید</h1>
        <ProductForm categories={cats} />
      </div>
    );
  const pid = Number(id);
  if (!Number.isInteger(pid)) notFound();
  const [product] = await db.select().from(products).where(eq(products.id, pid)).limit(1);
  if (!product) notFound();
  const [{ waiting }] = await db
    .select({ waiting: count() })
    .from(stockNotifications)
    .where(and(eq(stockNotifications.productId, pid), isNull(stockNotifications.notifiedAt)));
  const selected = ((await getProductCategories([pid])).get(pid) ?? []).map((c) => c.id);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-light">ویرایش: {product.name}</h1>
      {waiting > 0 && (
        <p className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {toFa(waiting)} نفر برای موجود شدن این محصول شماره موبایل ثبت کرده‌اند. پس از موجود شدن محصول، از بخش «درخواست‌های خبرم کن» به آن‌ها اطلاع دهید.
        </p>
      )}
      <ProductForm key={product.id} product={product} categories={cats} selectedCategoryIds={selected} />
    </div>
  );
}
