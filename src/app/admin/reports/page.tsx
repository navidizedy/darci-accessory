import Link from "next/link";
import type { Metadata } from "next";
import { Card } from "@/components/admin/AdminUI";
import { BarChart, BarList, Empty, Kpi, KpiGrid, RangeBar, Tabs, pct } from "@/components/admin/ReportUI";
import { ORDER_STATUSES, PAYMENT_STATUSES, formatDate, formatPrice, toFa } from "@/lib/format";
import {
  couponUsage,
  customerStats,
  deadStock,
  lowStockProducts,
  movementSeries,
  movementSummary,
  movementsByType,
  mostViewed,
  ordersByPayment,
  ordersByStatus,
  parseRange,
  rangeQuery,
  salesByCategory,
  salesByProvince,
  salesSeries,
  salesSummary,
  signupsSeries,
  stockByCategory,
  stockStats,
  topCustomers,
  topProducts,
  unsoldProducts,
} from "@/lib/report";
import { requireAdmin } from "@/lib/auth";
import { SmsReports } from "./SmsReports";
import { MOVEMENT_TYPES } from "@/lib/stock";

export const metadata: Metadata = { title: "گزارش‌ها" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const TABS = [
  { key: "sales", label: "گزارش فروش" },
  { key: "products", label: "محصولات و دسته‌ها" },
  { key: "customers", label: "مشتریان" },
  { key: "inventory", label: "انبار" },
  { key: "sms", label: "پیامک" },
];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === one(sp.tab)) ? (one(sp.tab) as string) : "sales";
  const range = parseRange(sp);
  const keep = rangeQuery(range);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">گزارش‌ها</h1>
        <p className="mt-1 text-sm text-ash">
          فروش واقعی یعنی سفارش‌های پرداخت‌شده · بازه: {formatDate(range.from)} تا {formatDate(new Date(range.to.getTime() - 1))}
        </p>
      </div>
      <Tabs items={TABS} current={tab} base="/admin/reports" keep={keep} />
      {tab !== "sms" && <RangeBar range={range} tab={tab} exportType={tab === "sales" ? "sales" : tab === "products" ? "products" : tab === "inventory" ? "inventory" : "customers"} />}
      {tab === "sales" && <Sales range={range} />}
      {tab === "products" && <Products range={range} />}
      {tab === "customers" && <Customers range={range} />}
      {tab === "inventory" && <InventoryTab range={range} />}
      {tab === "sms" && <SmsReports sp={sp} />}
    </div>
  );
}

type R = ReturnType<typeof parseRange>;

async function Sales({ range }: { range: R }) {
  const [sum, series, status, payment, provinces, coupons] = await Promise.all([
    salesSummary(range),
    salesSeries(range),
    ordersByStatus(range),
    ordersByPayment(range),
    salesByProvince(range),
    couponUsage(range),
  ]);
  const { rev, items } = sum;
  const avg = rev.n ? Math.round(rev.total / rev.n) : 0;
  const totalOrders = status.reduce((s, r) => s + r.n, 0) || 1;
  const paymentCount = payment.reduce((s, r) => s + r.n, 0);
  const totalPay = paymentCount || 1; // فقط برای جلوگیری از تقسیم بر صفر
  const margin = items.costedRevenue > 0 ? `${toFa(Math.round((items.profit / items.costedRevenue) * 100))}٪ حاشیه سود` : "قیمت خرید محصولات ثبت نشده";

  return (
    <>
      <KpiGrid>
        <Kpi label="فروش خالص (تومان)" value={formatPrice(rev.total)} sub={`${toFa(rev.n)} سفارش پرداخت‌شده`} />
        <Kpi label="میانگین ارزش سفارش (تومان)" value={formatPrice(avg)} sub={`${toFa(rev.buyers)} مشتری خریدار`} />
        <Kpi label="تعداد کالای فروخته‌شده" value={toFa(items.qty)} sub="مجموع تعداد اقلام" />
        <Kpi label="سود ناخالص (تومان)" value={formatPrice(items.profit)} sub={margin} tone={items.profit > 0 ? "green" : undefined} />
        <Kpi label="مجموع تخفیف‌ها (تومان)" value={formatPrice(rev.discount)} sub={`شامل ${formatPrice(rev.club)} تخفیف کلاب مشتریان`} />
        <Kpi label="در انتظار پرداخت (تومان)" value={formatPrice(sum.unpaid.total)} sub={`${toFa(sum.unpaid.n)} سفارش در انتظار · ${toFa(sum.failedPay.n)} ناموفق یا انصراف`} tone="amber" />
        <Kpi label="بازگشت وجه (تومان)" value={formatPrice(sum.refunded.total)} sub={`${toFa(sum.refunded.n)} سفارش`} tone={sum.refunded.n ? "red" : undefined} />
      </KpiGrid>

      <Card title={range.monthly ? "فروش ماهانه" : "فروش روزانه"}>
        <BarChart data={series} monthly={range.monthly} />
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="وضعیت سفارش‌ها">
          <BarList
            unit="سفارش"
            rows={Object.entries(ORDER_STATUSES).map(([k, v]) => {
              const n = status.find((s) => s.status === k)?.n ?? 0;
              return { label: v.label, value: n, extras: [`${toFa(Math.round((n / totalOrders) * 100))}٪ از کل سفارش‌ها`] };
            })}
          />
        </Card>
        <Card title="وضعیت پرداخت">
          <BarList
            unit="سفارش"
            rows={Object.entries(PAYMENT_STATUSES).map(([k, v]) => {
              const row = payment.find((s) => s.status === k);
              return { label: v, value: row?.n ?? 0, extras: [`${toFa(Math.round(((row?.n ?? 0) / totalPay) * 100))}٪ از کل سفارش‌ها`, `مبلغ: ${formatPrice(row?.total ?? 0)} تومان`] };
            })}
          />
          <p className="px-5 pb-4 text-xs text-mist">{toFa(paymentCount)} سفارش ثبت‌شده در بازه</p>
        </Card>
        <Card title="فروش به تفکیک استان">
          <BarList unit="تومان" rows={provinces.map((p) => ({ label: p.province, value: p.total, extras: [`${toFa(p.n)} سفارش`] }))} valueLabel={formatPrice} />
        </Card>
      </div>

      <Card title="کدهای تخفیف استفاده‌شده">
        {coupons.length === 0 ? (
          <Empty>در این بازه کد تخفیفی استفاده نشده است.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full">
              <thead><tr><th>کد</th><th>تعداد استفاده (بار)</th><th>مجموع تخفیف (تومان)</th><th>فروش (تومان)</th></tr></thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.code}>
                    <td className="font-medium" dir="ltr" style={{ textAlign: "right" }}>{c.code}</td>
                    <td>{toFa(c.n)}</td>
                    <td className="tabular-nums">{formatPrice(c.discount)}</td>
                    <td className="tabular-nums">{formatPrice(c.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

async function Products({ range }: { range: R }) {
  const [top, cats, unsold, viewed] = await Promise.all([topProducts(range, 15), salesByCategory(range), unsoldProducts(range), mostViewed()]);
  return (
    <>
      <Card title="پرفروش‌ترین محصولات">
        {top.length === 0 ? (
          <Empty />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full">
              <thead><tr><th>#</th><th>محصول</th><th>تعداد فروش (عدد)</th><th>تعداد سفارش</th><th>درآمد (تومان)</th><th>سود (تومان)</th></tr></thead>
              <tbody>
                {top.map((p, i) => (
                  <tr key={`${p.productId}-${p.name}`}>
                    <td className="text-mist">{toFa(i + 1)}</td>
                    <td className="font-medium">{p.productId ? <Link href={`/admin/products/${p.productId}`} className="hover:underline">{p.name}</Link> : p.name}</td>
                    <td>{toFa(p.qty)}</td>
                    <td>{toFa(p.orders)}</td>
                    <td className="tabular-nums">{formatPrice(p.revenue)}</td>
                    <td className="tabular-nums text-ash">{p.profit ? formatPrice(p.profit) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="فروش به تفکیک دسته‌بندی">
          <BarList unit="تومان" rows={cats.map((c) => ({ label: c.name, value: c.revenue, extras: [`${toFa(c.qty)} عدد فروخته‌شده`] }))} valueLabel={formatPrice} />
        </Card>
        <Card title="پربازدیدترین محصولات (کل زمان)">
          <div className="overflow-x-auto">
            <table className="admin-table w-full">
              <thead><tr><th>محصول</th><th>تعداد بازدید</th><th>تعداد فروش کل</th><th>نرخ تبدیل (٪)</th></tr></thead>
              <tbody>
                {viewed.map((p) => (
                  <tr key={p.id}>
                    <td><Link href={`/admin/products/${p.id}`} className="hover:underline">{p.name}</Link></td>
                    <td>{toFa(p.views)}</td>
                    <td>{toFa(p.sold)}</td>
                    <td className="text-ash">{pct(p.sold, p.views)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title="محصولات موجود بدون فروش در این بازه">
        {unsold.length === 0 ? (
          <Empty>همه‌ی محصولات موجود در این بازه فروش داشته‌اند.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full">
              <thead><tr><th>محصول</th><th>موجودی (عدد)</th><th>قیمت (تومان)</th></tr></thead>
              <tbody>
                {unsold.map((p) => (
                  <tr key={p.id}>
                    <td><Link href={`/admin/products/${p.id}`} className="hover:underline">{p.name}</Link></td>
                    <td>{toFa(p.stock)}</td>
                    <td className="tabular-nums">{formatPrice(p.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

async function Customers({ range }: { range: R }) {
  const [stats, top, signups, sum] = await Promise.all([customerStats(range), topCustomers(range), signupsSeries(range), salesSummary(range)]);
  return (
    <>
      <KpiGrid>
        <Kpi label="کل مشتریان" value={toFa(stats.all)} sub={`${toFa(stats.blocked)} مسدود`} />
        <Kpi label="ثبت‌نام جدید در بازه" value={toFa(sum.newCustomers)} />
        <Kpi label="مشتریان خریدار در بازه" value={toFa(stats.buyers)} sub={`${pct(stats.buyers, stats.all)} از کل مشتریان`} />
        <Kpi label="نرخ خرید مجدد" value={pct(stats.repeat, stats.buyers)} sub={`${toFa(stats.repeat)} مشتری با بیش از یک خرید`} />
      </KpiGrid>
      <div className="flex flex-wrap items-center gap-5 border border-bone bg-white p-5">
        <div className="flex h-14 min-w-14 items-center justify-center bg-linen px-3 text-3xl font-light tabular-nums">{toFa(stats.noOrder)}</div>
        <div className="flex-1">
          <p className="text-base font-medium">مشتریان بدون هیچ سفارش: {toFa(stats.noOrder)} نفر</p>
          <p className="mt-1 text-xs leading-6 text-ash">
            {pct(stats.noOrder, stats.all)} از کل مشتریان ثبت‌نام کرده‌اند ولی تا امروز هیچ سفارشی ثبت نکرده‌اند. می‌توانید با ارائه‌ی کد تخفیف آن‌ها را به خرید ترغیب کنید.
          </p>
        </div>
      </div>
      <Card title={range.monthly ? "ثبت‌نام ماهانه" : "ثبت‌نام روزانه"}>
        <BarChart data={signups.map((s) => ({ date: s.date, sum: s.n, n: s.n }))} monthly={range.monthly} unit="" countLabel="کاربر جدید" />
      </Card>
      <Card title="بهترین مشتریان بازه">
        {top.length === 0 ? (
          <Empty />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full">
              <thead><tr><th>#</th><th>مشتری</th><th>موبایل</th><th>تعداد سفارش</th><th>مجموع خرید (تومان)</th><th>آخرین خرید</th></tr></thead>
              <tbody>
                {top.map((c, i) => (
                  <tr key={c.phone}>
                    <td className="text-mist">{toFa(i + 1)}</td>
                    <td className="font-medium">{c.name}</td>
                    <td dir="ltr" className="text-right text-ash">{toFa(c.phone)}</td>
                    <td>{toFa(c.n)}</td>
                    <td className="tabular-nums">{formatPrice(c.total)}</td>
                    <td className="text-xs text-ash">{formatDate(c.last)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

async function InventoryTab({ range }: { range: R }) {
  const [st, cats, dead, mv, byType, series, low] = await Promise.all([
    stockStats(),
    stockByCategory(),
    deadStock(range),
    movementSummary(range),
    movementsByType(range),
    movementSeries(range),
    lowStockProducts(),
  ]);
  const totalChanges = byType.reduce((s, r) => s + r.n, 0) || 1;
  return (
    <>
      <KpiGrid>
        <Kpi label="تعداد کل کالا در انبار" value={toFa(st.units)} sub={`${toFa(st.products)} محصول`} />
        <Kpi label="ارزش موجودی به قیمت فروش (تومان)" value={formatPrice(st.saleValue)} />
        <Kpi label="ارزش موجودی به قیمت خرید (تومان)" value={formatPrice(st.costValue)} sub={st.costedUnits < st.units ? "برای بخشی از کالاها قیمت خرید ثبت نشده" : undefined} />
        <Kpi label="کم‌موجودی / ناموجود (تعداد محصول)" value={`${toFa(st.low)} / ${toFa(st.out)}`} tone={st.out ? "red" : st.low ? "amber" : undefined} sub={<Link href="/admin/inventory?status=low" className="underline">مشاهده در انبار</Link>} />
      </KpiGrid>

      <KpiGrid>
        <Kpi label="ورود به انبار در بازه (عدد)" value={toFa(mv.inUnits)} sub={`${toFa(mv.receivedUnits)} عدد از خرید و ورود کالا`} tone={mv.inUnits ? "green" : undefined} />
        <Kpi label="خروج از انبار در بازه (عدد)" value={toFa(mv.outUnits)} sub={`${toFa(mv.soldUnits)} عدد فروش سفارش‌ها`} />
        <Kpi label="ضایعات و آسیب‌دیده (عدد)" value={toFa(mv.damagedUnits)} tone={mv.damagedUnits ? "red" : undefined} />
        <Kpi label="تعداد تغییرات ثبت‌شده در بازه" value={toFa(mv.changes)} sub={<Link href={`/admin/inventory/movements?${rangeQuery(range)}`} className="underline">مشاهده‌ی دفتر گردش انبار</Link>} />
      </KpiGrid>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={range.monthly ? "خروج ماهانه از انبار (عدد کالا)" : "خروج روزانه از انبار (عدد کالا)"}>
          <BarChart data={series.map((s) => ({ date: s.date, sum: s.outUnits, n: s.n }))} monthly={range.monthly} unit="عدد" countLabel="تغییر" />
        </Card>
        <Card title={range.monthly ? "ورود ماهانه به انبار (عدد کالا)" : "ورود روزانه به انبار (عدد کالا)"}>
          <BarChart data={series.map((s) => ({ date: s.date, sum: s.inUnits, n: s.n }))} monthly={range.monthly} unit="عدد" countLabel="تغییر" />
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="گردش انبار به تفکیک نوع تغییر">
          <BarList
            unit="تغییر"
            rows={byType.map((t) => ({
              label: MOVEMENT_TYPES[t.type]?.label ?? t.type,
              value: t.n,
              extras: [`${toFa(Math.round((t.n / totalChanges) * 100))}٪ از کل تغییرات`, `جمع تغییر موجودی: ${t.net > 0 ? "+" : ""}${toFa(t.net)} عدد`],
            }))}
          />
        </Card>
        <Card title="ارزش موجودی به تفکیک دسته">
          <BarList unit="تومان" rows={cats.map((c) => ({ label: c.name, value: c.value, extras: [`${toFa(c.units)} عدد موجودی`, `${toFa(c.products)} محصول`] }))} valueLabel={formatPrice} />
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="نیازمند شارژ (کم‌موجود و ناموجود)">
          {low.length === 0 ? (
            <Empty>کالای کم‌موجود یا ناموجودی وجود ندارد.</Empty>
          ) : (
            <table className="admin-table w-full">
              <thead><tr><th>محصول</th><th>موجودی (عدد)</th><th>تعداد فروش کل</th></tr></thead>
              <tbody>
                {low.map((p) => (
                  <tr key={p.id}>
                    <td><Link href={`/admin/inventory/${p.id}`} className="hover:underline">{p.name}</Link></td>
                    <td><span className={`inline-block min-w-10 px-2 py-0.5 text-center text-xs ${p.stock <= 0 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>{p.stock <= 0 ? "ناموجود" : toFa(p.stock)}</span></td>
                    <td>{toFa(p.sold)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="کالاهای راکد (موجود، بدون فروش در بازه‌ی انتخابی)">
          {dead.length === 0 ? (
            <Empty>کالای راکدی وجود ندارد.</Empty>
          ) : (
            <table className="admin-table w-full">
              <thead><tr><th>محصول</th><th>موجودی (عدد)</th><th>ارزش (تومان)</th></tr></thead>
              <tbody>
                {dead.map((p) => (
                  <tr key={p.id}>
                    <td><Link href={`/admin/inventory/${p.id}`} className="hover:underline">{p.name}</Link></td>
                    <td>{toFa(p.stock)}</td>
                    <td className="tabular-nums">{formatPrice(p.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}
