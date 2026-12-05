import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { products, stockMovements, users } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { Kpi, KpiGrid } from "@/components/admin/ReportUI";
import { StockAdjustForm } from "@/components/admin/Forms3";
import { MovementsTable } from "@/components/admin/MovementsTable";
import { formatPrice, parseId, toFa } from "@/lib/format";
import { LOW_STOCK } from "@/lib/stock";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "انبار محصول" };
export const dynamic = "force-dynamic";

export default async function InventoryProduct({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const pid = parseId((await params).id);
  if (!pid) notFound();
  const [p] = await db.select().from(products).where(eq(products.id, pid)).limit(1);
  if (!p) notFound();
  const rows = await db
    .select({ m: stockMovements, userName: users.name })
    .from(stockMovements)
    .leftJoin(users, eq(users.id, stockMovements.userId))
    .where(eq(stockMovements.productId, pid))
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(100);
  const price = p.salePrice ?? p.price;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/inventory" className="link-u text-xs text-ash">← بازگشت به انبار</Link>
        <h1 className="mt-2 text-2xl font-light">{p.name}</h1>
        <p className="mt-1 text-sm text-ash">{p.sku || "بدون کد"} · <Link href={`/admin/products/${p.id}`} className="underline">ویرایش محصول</Link></p>
      </div>
      <KpiGrid cols={3}>
        <Kpi label="موجودی فعلی" value={toFa(p.stock)} tone={p.stock === 0 ? "red" : p.stock <= LOW_STOCK ? "amber" : undefined} sub={p.stock === 0 ? "ناموجود" : p.stock <= LOW_STOCK ? "کم‌موجودی" : "وضعیت مناسب"} />
        <Kpi label="ارزش موجودی (تومان)" value={formatPrice(price * p.stock)} sub={p.costPrice ? `به قیمت خرید: ${formatPrice(p.costPrice * p.stock)}` : "قیمت خرید ثبت نشده"} />
        <Kpi label="تعداد فروش کل" value={toFa(p.soldCount)} />
      </KpiGrid>
      <Card title="ثبت تغییر موجودی"><div className="p-5"><StockAdjustForm productId={p.id} /></div></Card>
      <Card title="تاریخچه گردش این کالا (۱۰۰ مورد آخر)">
        <MovementsTable rows={rows.map((r) => ({ ...r.m, userName: r.userName, productName: p.name }))} hideProduct />
      </Card>
    </div>
  );
}
