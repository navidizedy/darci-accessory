import Link from "next/link";
import type { Metadata } from "next";
import { and, asc, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { Card, ParamSelect, SearchInput } from "@/components/admin/AdminUI";
import { Pagination } from "@/components/Pagination";
import { StatusBadge } from "@/components/StatusBadge";
import { ORDER_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES, PAYMENT_TONES, formatDateTime, formatPrice, normalizeFa, toFa } from "@/lib/format";
import { escapeLike } from "@/lib/queries";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "سفارش‌ها" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AdminOrders({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = one(sp.q);
  const conds: (SQL | undefined)[] = [];
  if (q) {
    const t = `%${escapeLike(normalizeFa(q))}%`;
    conds.push(or(ilike(orders.code, t), ilike(orders.customerName, t), ilike(orders.phone, t)));
  }
  const status = one(sp.status);
  if (status && status in ORDER_STATUSES) conds.push(eq(orders.status, status));
  const pay = one(sp.pay);
  if (pay && pay in PAYMENT_STATUSES) conds.push(eq(orders.paymentStatus, pay));
  const where = and(...conds);
  // خروجی اکسل همان فیلترهای فعلی صفحه را رعایت می‌کند
  const exportParams = new URLSearchParams({ type: "orders" });
  if (q) exportParams.set("q", q);
  if (status && status in ORDER_STATUSES) exportParams.set("status", status);
  if (pay && pay in PAYMENT_STATUSES) exportParams.set("pay", pay);
  const exportQuery = exportParams.toString();
  const sort = one(sp.sort);
  const order = sort === "oldest" ? asc(orders.createdAt) : sort === "total_desc" ? desc(orders.total) : sort === "total_asc" ? asc(orders.total) : desc(orders.createdAt);

  const pageSize = 12;
  const [{ total }] = await db.select({ total: count() }).from(orders).where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(one(sp.page)) || 1), pageCount);
  const rows = await db.select().from(orders).where(where).orderBy(order, desc(orders.id)).limit(pageSize).offset((page - 1) * pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light">سفارش‌ها</h1>
          <p className="mt-1 text-sm text-ash">{toFa(total)} سفارش</p>
        </div>
        <Link href={`/admin/reports/export?${exportQuery}`} prefetch={false} className="btn btn-outline btn-sm">خروجی اکسل</Link>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="کد سفارش، نام یا موبایل…" />
        <ParamSelect param="status" label="همه وضعیت‌ها" options={Object.entries(ORDER_STATUSES).map(([value, v]) => ({ value, label: v.label }))} />
        <ParamSelect param="pay" label="وضعیت پرداخت" options={Object.entries(PAYMENT_STATUSES).map(([value, label]) => ({ value, label }))} />
        <ParamSelect param="sort" label="جدیدترین" options={[{ value: "oldest", label: "قدیمی‌ترین" }, { value: "total_desc", label: "بیشترین مبلغ" }, { value: "total_asc", label: "کمترین مبلغ" }]} />
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>کد سفارش</th><th>مشتری</th><th>شهر</th><th>مبلغ (تومان)</th><th>پرداخت</th><th>وضعیت</th><th>تاریخ</th><th /></tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td className="font-medium">{o.code}</td>
                  <td>{o.customerName}<span className="block text-xs text-mist" dir="ltr">{toFa(o.phone)}</span></td>
                  <td className="text-ash">{o.city}</td>
                  <td className="tabular-nums">{formatPrice(o.total)}</td>
                  <td className="text-xs"><span className={PAYMENT_TONES[o.paymentStatus] ?? "text-ash"}>{PAYMENT_STATUSES[o.paymentStatus] ?? o.paymentStatus}</span><span className="block text-mist">{PAYMENT_METHODS[o.paymentMethod] ?? o.paymentMethod}</span></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap text-xs text-ash">{formatDateTime(o.createdAt)}</td>
                  <td><Link href={`/admin/orders/${o.id}`} className="btn btn-outline btn-sm !h-8 !px-3 text-xs">جزئیات</Link></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8} className="py-14 text-center text-ash">سفارشی پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination basePath="/admin/orders" params={sp} page={page} pageCount={pageCount} variant="admin" />
    </div>
  );
}
