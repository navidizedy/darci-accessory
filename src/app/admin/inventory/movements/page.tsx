import Link from "next/link";
import type { Metadata } from "next";
import { and, count, desc, eq, gte, ilike, lt, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { products, stockMovements, users } from "@/db/schema";
import { Card, ParamSelect, SearchInput } from "@/components/admin/AdminUI";
import { MovementsTable } from "@/components/admin/MovementsTable";
import { RangeBar } from "@/components/admin/ReportUI";
import { Pagination } from "@/components/Pagination";
import { normalizeFa, toFa } from "@/lib/format";
import { escapeLike } from "@/lib/queries";
import { parseRange } from "@/lib/report";
import { MOVEMENT_TYPES } from "@/lib/stock";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "دفتر گردش انبار" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function MovementsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const range = parseRange({ range: one(sp.range) ?? "30d", from: one(sp.from), to: one(sp.to) });
  const conds: (SQL | undefined)[] = [gte(stockMovements.createdAt, range.from), lt(stockMovements.createdAt, range.to)];
  const type = one(sp.type);
  if (type && MOVEMENT_TYPES[type]) conds.push(eq(stockMovements.type, type));
  const q = one(sp.q);
  if (q) {
    const t = `%${escapeLike(normalizeFa(q))}%`;
    conds.push(or(ilike(products.name, t), ilike(products.sku, t), ilike(stockMovements.ref, t)));
  }
  const where = and(...conds);
  const pageSize = 25;
  const [{ total }] = await db.select({ total: count() }).from(stockMovements).innerJoin(products, eq(products.id, stockMovements.productId)).where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(one(sp.page)) || 1), pageCount);
  const rows = await db
    .select({ m: stockMovements, productName: products.name, userName: users.name })
    .from(stockMovements)
    .innerJoin(products, eq(products.id, stockMovements.productId))
    .leftJoin(users, eq(users.id, stockMovements.userId))
    .where(where)
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/inventory" className="link-u text-xs text-ash">← بازگشت به انبار</Link>
        <h1 className="mt-2 text-2xl font-light">دفتر گردش انبار</h1>
        <p className="mt-1 text-sm text-ash">{toFa(total)} تغییر موجودی در بازه‌ی انتخابی</p>
      </div>
      <RangeBar range={range} base="/admin/inventory/movements" exportType="movements" />
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="نام محصول، کد یا شماره مرجع…" />
        <ParamSelect param="type" label="همه‌ی انواع" options={Object.entries(MOVEMENT_TYPES).map(([value, v]) => ({ value, label: v.label }))} />
      </div>
      <Card>
        <MovementsTable rows={rows.map((r) => ({ ...r.m, productName: r.productName, userName: r.userName }))} />
      </Card>
      <Pagination basePath="/admin/inventory/movements" params={sp} page={page} pageCount={pageCount} variant="admin" />
    </div>
  );
}
