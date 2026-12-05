import Link from "next/link";
import type { Metadata } from "next";
import { and, count, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { orders, tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getUserSpending } from "@/lib/club";
import { ORDER_STATUSES, formatDate, formatNumber, toFa } from "@/lib/format";

export const metadata: Metadata = { title: "پنل کاربری" };

const PILL: Record<string, string> = { amber: "amber", blue: "blue", violet: "blue", green: "green", red: "red" };

export default async function PanelHome() {
  const user = await requireUser("/panel");
  const [[all], [active], sp, recent] = await Promise.all([
    db.select({ n: count() }).from(orders).where(eq(orders.userId, user.id)),
    // تیکت‌های باز: همه‌ی تیکت‌هایی که هنوز بسته نشده‌اند (در انتظار پاسخ یا پاسخ‌داده‌شده)
    db.select({ n: count() }).from(tickets).where(and(eq(tickets.userId, user.id), ne(tickets.status, "closed"))),
    getUserSpending(user.id),
    db.select().from(orders).where(eq(orders.userId, user.id)).orderBy(desc(orders.createdAt)).limit(5),
  ]);
  return (
    <>
      <div className="v-stat">
        <div><small>کل سفارش‌ها</small><b>{toFa(all.n)}</b></div>
        <div><small>سفارش‌های موفق</small><b>{toFa(sp.count)}</b></div>
        <div><small>تیکت‌های باز</small><b>{toFa(active.n)}</b></div>
        <div><small>مجموع خرید</small><b>{toFa(formatNumber(sp.spent))}{sp.spent > 0 && <em> تومان</em>}</b></div>
      </div>
      <div className="v-box v-pbox">
        <div className="v-pbar">
          <h2>آخرین سفارش‌ها</h2>
          <Link href="/panel/orders" className="v-btn ghost sm">همه سفارش‌ها</Link>
        </div>
        {recent.length === 0 ? (
          <div className="v-pempty">
            <h3>هنوز سفارشی ثبت نکرده‌اید</h3>
            <Link href="/shop" className="v-btn">شروع خرید</Link>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="v-tbl"><thead><tr><th>کد</th><th className="hm">تاریخ</th><th>مبلغ</th><th>وضعیت</th><th /></tr></thead><tbody>
              {recent.map((r) => { const s = ORDER_STATUSES[r.status as keyof typeof ORDER_STATUSES]; return (
                <tr key={r.id}><td><Link href={`/panel/orders/${r.code}`} dir="ltr"><b>{r.code}</b></Link></td><td className="hm">{formatDate(r.createdAt)}</td><td>{toFa(formatNumber(r.total))}</td><td><span className={`v-pill ${PILL[s?.tone ?? "amber"]}`}>{s?.label ?? r.status}</span></td><td><Link href={`/panel/orders/${r.code}`} className="v-btn ghost sm">جزئیات سفارش</Link></td></tr>); })}
            </tbody></table>
          </div>
        )}
      </div>
    </>
  );
}
