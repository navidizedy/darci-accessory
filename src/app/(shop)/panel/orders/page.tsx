import Link from "next/link";
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ORDER_STATUSES, PAYMENT_STATUSES, formatDate, formatNumber, toFa } from "@/lib/format";

export const metadata: Metadata = { title: "سفارش‌های من" };
const PILL: Record<string, string> = { amber: "amber", blue: "blue", violet: "blue", green: "green", red: "red" };

export default async function OrdersPage() {
  const user = await requireUser("/panel/orders");
  const rows = await db.select().from(orders).where(eq(orders.userId, user.id)).orderBy(desc(orders.createdAt)).limit(100);
  return (
    <div className="v-box v-pbox">
      <h1 className="v-ptitle">سفارش‌های من</h1>
      {rows.length === 0 ? (
        <div className="v-pempty">
          <h3>سفارشی ثبت نشده</h3>
          <Link href="/shop" className="v-btn">رفتن به فروشگاه</Link>
        </div>
      ) : (
        <>
          {/* دسکتاپ: جدول کامل */}
          <div className="v-ord-tbl" style={{ overflowX: "auto" }}>
            <table className="v-tbl">
              <thead><tr><th>کد سفارش</th><th>تاریخ</th><th>مبلغ (تومان)</th><th>پرداخت</th><th>وضعیت</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const s = ORDER_STATUSES[r.status as keyof typeof ORDER_STATUSES];
                  return (
                    <tr key={r.id}>
                      <td><Link href={`/panel/orders/${r.code}`} dir="ltr"><b>{r.code}</b></Link></td>
                      <td>{formatDate(r.createdAt)}</td>
                      <td>{toFa(formatNumber(r.total))}</td>
                      <td>{PAYMENT_STATUSES[r.paymentStatus] ?? r.paymentStatus}</td>
                      <td><span className={`v-pill ${PILL[s?.tone ?? "amber"]}`}>{s?.label ?? r.status}</span></td>
                      <td><Link href={`/panel/orders/${r.code}`} className="v-btn ghost sm">جزئیات سفارش</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* موبایل: کارت برای هر سفارش با همه‌ی اطلاعات */}
          <div className="v-ord-cards">
            {rows.map((r) => {
              const s = ORDER_STATUSES[r.status as keyof typeof ORDER_STATUSES];
              return (
                <div key={r.id} className="v-ord-card">
                  <div className="top">
                    <b dir="ltr">{r.code}</b>
                    <span className={`v-pill ${PILL[s?.tone ?? "amber"]}`}>{s?.label ?? r.status}</span>
                  </div>
                  <dl>
                    <div><dt>تاریخ ثبت</dt><dd>{formatDate(r.createdAt)}</dd></div>
                    <div><dt>مبلغ</dt><dd>{toFa(formatNumber(r.total))} تومان</dd></div>
                    <div><dt>وضعیت پرداخت</dt><dd>{PAYMENT_STATUSES[r.paymentStatus] ?? r.paymentStatus}</dd></div>
                  </dl>
                  <Link href={`/panel/orders/${r.code}`} className="v-btn ghost sm block">مشاهده‌ی جزئیات سفارش</Link>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
