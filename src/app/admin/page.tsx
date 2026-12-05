import Link from "next/link";
import type { Metadata } from "next";
import { and, count, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { orders, products, users } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { CountUp } from "@/components/admin/CountUp";
import { StatusBadge } from "@/components/StatusBadge";
import { ORDER_STATUSES, formatDateTime, formatPrice, formatShortDate, toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";
import { tehranAddDays, tehranIsoDay, tehranStartOfDay } from "@/lib/tz";

export const metadata: Metadata = { title: "داشبورد" };

export default async function DashboardPage() {
  await requireAdmin();
  const today = tehranStartOfDay();
  const since = tehranAddDays(today, -13);
  // فروش واقعی = سفارش‌هایی که پرداخت آن‌ها از طریق درگاه تأیید شده است
  const notCancelled = eq(orders.paymentStatus, "paid");

  const [
    [rev],
    [todayStats],
    [cust],
    [prodCount],
    daily,
    byStatus,
    recent,
    top,
    low,
  ] = await Promise.all([
    db.select({ sum: sql<number>`coalesce(sum(${orders.total}),0)`.mapWith(Number), n: count() }).from(orders).where(notCancelled),
    db.select({ sum: sql<number>`coalesce(sum(${orders.total}),0)`.mapWith(Number), n: count() }).from(orders).where(and(notCancelled, gte(orders.createdAt, today))),
    db.select({ n: count() }).from(users).where(eq(users.role, "customer")),
    db.select({ n: count() }).from(products),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ((${orders.createdAt} at time zone 'UTC') at time zone 'Asia/Tehran')), 'YYYY-MM-DD')`,
        sum: sql<number>`coalesce(sum(${orders.total}),0)`.mapWith(Number),
        n: count(),
      })
      .from(orders)
      .where(and(notCancelled, gte(orders.createdAt, since)))
      .groupBy(sql`1`),
    db.select({ status: orders.status, n: count() }).from(orders).groupBy(orders.status),
    db.select().from(orders).orderBy(desc(orders.createdAt)).limit(7),
    db.select().from(products).orderBy(desc(products.soldCount)).limit(5),
    db.select().from(products).where(lte(products.stock, 5)).orderBy(products.stock).limit(5),
  ]);

  const map = new Map(daily.map((d) => [d.day, d]));
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = tehranAddDays(since, i);
    const key = tehranIsoDay(d);
    return { date: d, sum: map.get(key)?.sum ?? 0, n: map.get(key)?.n ?? 0 };
  });
  const maxSum = Math.max(1, ...days.map((d) => d.sum));
  const totalOrders = byStatus.reduce((s, r) => s + r.n, 0) || 1;

  const stats = [
    { label: "کل فروش (تومان)", value: rev.sum, sub: `${toFa(rev.n)} سفارش پرداخت‌شده` },
    { label: "فروش امروز (تومان)", value: todayStats.sum, sub: `${toFa(todayStats.n)} سفارش پرداخت‌شده امروز` },
    { label: "مشتریان", value: cust.n, sub: "کاربر ثبت‌نام‌شده" },
    { label: "محصولات", value: prodCount.n, sub: `${toFa(low.length)} مورد کم‌موجودی` },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">داشبورد</h1>
        <p className="mt-1 text-sm text-ash">نگاهی کلی به وضعیت فروشگاه</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className="fade-up border border-bone bg-white p-5" style={{ "--d": `${i * 70}ms` } as React.CSSProperties}>
            <p className="text-xs text-ash">{s.label}</p>
            <p className="mt-3 text-3xl font-light"><CountUp value={s.value} /></p>
            <p className="mt-2 text-xs text-mist">{s.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="فروش ۱۴ روز اخیر">
          <div className="p-5">
            <div className="flex h-56 items-end gap-2" dir="ltr">
              {days.map((d, i) => (
                <div key={i} className="group relative flex h-full flex-1 flex-col justify-end">
                  <div
                    className="origin-bottom animate-[bar_1s_var(--ease-lux)_both] bg-ink/90 transition-colors group-hover:bg-ink"
                    style={{ height: `${Math.max(2, (d.sum / maxSum) * 100)}%`, animationDelay: `${i * 40}ms` }}
                  />
                  <div className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap bg-ink px-2.5 py-1.5 text-[0.7rem] text-paper opacity-0 transition-opacity group-hover:opacity-100" dir="rtl">
                    {formatPrice(d.sum)} تومان · {toFa(d.n)} سفارش
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2" dir="ltr">
              {days.map((d, i) => (
                <span key={i} className="flex-1 text-center text-[0.6rem] text-mist">
                  {i % 2 === 0 ? formatShortDate(d.date) : ""}
                </span>
              ))}
            </div>
          </div>
        </Card>

        <Card title="وضعیت سفارش‌ها">
          <ul className="space-y-4 p-5">
            {Object.entries(ORDER_STATUSES).map(([k, v]) => {
              const n = byStatus.find((r) => r.status === k)?.n ?? 0;
              return (
                <li key={k}>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span>{v.label}</span>
                    <span className="font-medium tabular-nums text-ink">{toFa(n)} <span className="text-xs font-normal text-mist">سفارش</span></span>
                  </div>
                  <div className="h-1.5 bg-linen">
                    <div className="h-full bg-ink transition-all duration-1000 ease-lux" style={{ width: `${(n / totalOrders) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="آخرین سفارش‌ها" action={<Link href="/admin/orders" className="link-u text-xs">همه سفارش‌ها</Link>}>
          <div className="overflow-x-auto">
            <table className="admin-table w-full">
              <thead>
                <tr><th>کد</th><th>مشتری</th><th>مبلغ (تومان)</th><th>وضعیت</th><th>تاریخ</th></tr>
              </thead>
              <tbody>
                {recent.map((o) => (
                  <tr key={o.id}>
                    <td><Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.code}</Link></td>
                    <td>{o.customerName}</td>
                    <td className="tabular-nums">{formatPrice(o.total)}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td className="whitespace-nowrap text-xs text-ash">{formatDateTime(o.createdAt)}</td>
                  </tr>
                ))}
                {recent.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-ash">هنوز سفارشی ثبت نشده است.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card title="پرفروش‌ترین محصولات">
            {top.length === 0 && <p className="p-5 text-sm text-ash">هنوز محصولی ثبت نشده است.</p>}
            <ul className="divide-y divide-bone">
              {top.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.images[0]} alt="" className="h-11 w-9 bg-linen object-cover" />
                  <Link href={`/admin/products/${p.id}`} className="flex-1 truncate text-sm">{p.name}</Link>
                  <span className="text-xs text-ash">{toFa(p.soldCount)} فروش</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="کم‌موجودی‌ها">
            {low.length === 0 ? (
              <p className="p-5 text-sm text-ash">{prodCount.n === 0 ? "هنوز محصولی ثبت نشده است." : "همه‌چیز موجود است."}</p>
            ) : (
              <ul className="divide-y divide-bone">
                {low.map((p) => (
                  <li key={p.id} className="flex items-center justify-between px-5 py-3 text-sm">
                    <Link href={`/admin/products/${p.id}`} className="truncate">{p.name}</Link>
                    <span className={`px-2 py-0.5 text-xs ${p.stock === 0 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                      {p.stock === 0 ? "ناموجود" : `${toFa(p.stock)} عدد`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
