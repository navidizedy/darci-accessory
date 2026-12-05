import Link from "next/link";
import type { Metadata } from "next";
import { and, count, desc, eq, gte, ilike, lt, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { Card, ParamSelect, SearchInput } from "@/components/admin/AdminUI";
import { Kpi, KpiGrid, RangeBar, pct } from "@/components/admin/ReportUI";
import { Pagination } from "@/components/Pagination";
import { StatusBadge } from "@/components/StatusBadge";
import { PAYMENT_FAILED_STATUSES, PAYMENT_STATUSES, PAYMENT_TONES, formatDateTime, formatPrice, normalizeFa, toFa } from "@/lib/format";
import { escapeLike } from "@/lib/queries";
import { parseRange } from "@/lib/report";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "پرداخت‌ها" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const range = parseRange({ range: one(sp.range) ?? "30d", from: one(sp.from), to: one(sp.to) });
  const base: SQL[] = [gte(orders.createdAt, range.from), lt(orders.createdAt, range.to)];
  const conds: SQL[] = [...base];
  const st = one(sp.status);
  if (st && PAYMENT_STATUSES[st]) conds.push(eq(orders.paymentStatus, st));
  const q = one(sp.q);
  if (q) {
    const t = `%${escapeLike(normalizeFa(q))}%`;
    conds.push(or(ilike(orders.code, t), ilike(orders.phone, t), ilike(orders.customerName, t)) as SQL);
  }
  const where = and(...conds);
  const pageSize = 15;

  const [stats, [{ total }]] = await Promise.all([
    db
      .select({ s: orders.paymentStatus, n: count(), sum: sql<number>`coalesce(sum(${orders.total}),0)`.mapWith(Number) })
      .from(orders)
      .where(and(...base))
      .groupBy(orders.paymentStatus),
    db.select({ total: count() }).from(orders).where(where),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(one(sp.page)) || 1), pageCount);
  const rows = await db.select().from(orders).where(where).orderBy(desc(orders.createdAt), desc(orders.id)).limit(pageSize).offset((page - 1) * pageSize);

  const get = (k: string) => stats.find((x) => x.s === k) ?? { n: 0, sum: 0 };
  const all = stats.reduce((s, x) => s + x.n, 0);
  const failedAgg = (PAYMENT_FAILED_STATUSES as readonly string[]).reduce((a, k) => ({ n: a.n + get(k).n, sum: a.sum + get(k).sum }), { n: 0, sum: 0 });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">پرداخت‌ها و تراکنش‌ها</h1>
        <p className="mt-1 text-sm text-ash">وضعیت پرداخت همه‌ی سفارش‌ها؛ پس از اتصال درگاه زرین‌پال، وضعیت‌ها به‌صورت خودکار از نتیجه‌ی تراکنش ثبت می‌شود</p>
      </div>

      <RangeBar range={range} base="/admin/payments" exportType="payments" />

      <KpiGrid>
        <Kpi label="دریافتی موفق (تومان)" value={formatPrice(get("paid").sum)} sub={`${toFa(get("paid").n)} تراکنش`} tone="green" />
        <Kpi label="در انتظار پرداخت (تومان)" value={formatPrice(get("unpaid").sum)} sub={`${toFa(get("unpaid").n)} سفارش`} tone="amber" />
        <Kpi label="ناموفق / انصراف / منقضی (تومان)" value={formatPrice(failedAgg.sum)} sub={`${toFa(failedAgg.n)} تراکنش`} tone={failedAgg.n ? "red" : undefined} />
        <Kpi label="بازگشت وجه (تومان)" value={formatPrice(get("refunded").sum)} sub={`نرخ موفقیت پرداخت: ${pct(get("paid").n, all)}`} />
      </KpiGrid>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="کد سفارش، نام یا موبایل…" />
        <ParamSelect param="status" label="همه‌ی وضعیت‌ها" options={Object.entries(PAYMENT_STATUSES).map(([value, label]) => ({ value, label }))} />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>سفارش</th><th>مشتری</th><th>مبلغ (تومان)</th><th>وضعیت پرداخت</th><th>تاریخ پرداخت</th><th>وضعیت سفارش</th></tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.code}</Link><p className="text-xs text-mist">{formatDateTime(o.createdAt)}</p></td>
                  <td>{o.customerName}<p className="text-xs text-mist" dir="ltr" style={{ textAlign: "right" }}>{toFa(o.phone)}</p></td>
                  <td className="tabular-nums">{formatPrice(o.total)}</td>
                  <td className={`text-sm ${PAYMENT_TONES[o.paymentStatus] ?? ""}`}>{PAYMENT_STATUSES[o.paymentStatus] ?? o.paymentStatus}</td>
                  <td className="whitespace-nowrap text-xs text-ash">{o.paidAt ? formatDateTime(o.paidAt) : "—"}</td>
                  <td><StatusBadge status={o.status} /></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="py-14 text-center text-ash">تراکنشی پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination basePath="/admin/payments" params={sp} page={page} pageCount={pageCount} variant="admin" />
    </div>
  );
}
