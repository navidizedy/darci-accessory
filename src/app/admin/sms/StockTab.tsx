import Link from "next/link";
import { and, asc, count, desc, eq, gt, ilike, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { products, stockNotifications } from "@/db/schema";
import { Card, ParamSelect, SearchInput } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Kpi, KpiGrid } from "@/components/admin/ReportUI";
import { Pagination } from "@/components/Pagination";
import { deleteNotifyRequest, notifyAllForProduct, toggleNotifyRequest } from "@/app/actions/notify";
import { formatDateTime, normalizeFa, toFa } from "@/lib/format";
import { escapeLike } from "@/lib/queries";
import { BulkSendForm } from "@/components/admin/SmsParts";
import { sendStockSms } from "@/app/actions/sms";
import { smsApiConfigured, smsLineNumber } from "@/lib/sms";
import { siteUrl } from "@/lib/site";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** محصول «اکنون موجود» است: فعال بودن و موجودی بیشتر از صفر */
const availableNow = and(eq(products.isActive, true), gt(products.stock, 0)) as SQL;

export async function StockTab({ sp }: { sp: SP }) {
  const conds: (SQL | undefined)[] = [];
  const q = one(sp.q);
  if (q) {
    const t = `%${escapeLike(normalizeFa(q))}%`;
    conds.push(or(ilike(stockNotifications.phone, t), ilike(products.name, t), ilike(products.sku, t)));
  }
  const st = one(sp.status);
  if (st === "pending") conds.push(isNull(stockNotifications.notifiedAt));
  if (st === "notified") conds.push(isNotNull(stockNotifications.notifiedAt));
  const av = one(sp.avail);
  if (av === "available") conds.push(availableNow);
  if (av === "unavailable") conds.push(sql`not (${availableNow})`);
  const where = and(...conds);

  const pageSize = 15;
  const [[{ total }], [kpi], waitingByProduct] = await Promise.all([
    db.select({ total: count() }).from(stockNotifications).innerJoin(products, eq(products.id, stockNotifications.productId)).where(where),
    db
      .select({
        all: count(),
        pending: sql<number>`count(*) filter (where ${stockNotifications.notifiedAt} is null)`.mapWith(Number),
        ready: sql<number>`count(*) filter (where ${stockNotifications.notifiedAt} is null and ${availableNow})`.mapWith(Number),
        done: sql<number>`count(*) filter (where ${stockNotifications.notifiedAt} is not null)`.mapWith(Number),
      })
      .from(stockNotifications)
      .innerJoin(products, eq(products.id, stockNotifications.productId)),
    db
      .select({
        id: products.id,
        name: products.name,
        stock: products.stock,
        slug: products.slug,
        isActive: products.isActive,
        n: count(),
      })
      .from(stockNotifications)
      .innerJoin(products, eq(products.id, stockNotifications.productId))
      .where(isNull(stockNotifications.notifiedAt))
      .groupBy(products.id)
      .orderBy(desc(count()), asc(products.name))
      .limit(50),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(one(sp.page)) || 1), pageCount);
  const rows = await db
    .select({ n: stockNotifications, p: products })
    .from(stockNotifications)
    .innerJoin(products, eq(products.id, stockNotifications.productId))
    .where(where)
    .orderBy(desc(stockNotifications.createdAt), desc(stockNotifications.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ash">شماره‌هایی که مشتریان برای اطلاع از موجود شدن محصولات ناموجود ثبت کرده‌اند. پس از موجود شدن محصول، برایشان پیامک گروهی بفرستید (بدون قالب).</p>
        <Link href="/admin/reports/export?type=notify" prefetch={false} className="btn btn-outline btn-sm">خروجی اکسل</Link>
      </div>

      <KpiGrid>
        <Kpi label="کل درخواست‌ها" value={toFa(kpi.all)} />
        <Kpi label="در انتظار اطلاع‌رسانی" value={toFa(kpi.pending)} tone={kpi.pending ? "amber" : undefined} />
        <Kpi label="محصول موجود شده، منتظر خبر" value={toFa(kpi.ready)} tone={kpi.ready ? "red" : undefined} sub={kpi.ready ? "به این مشتریان اطلاع دهید" : undefined} />
        <Kpi label="اطلاع داده شده" value={toFa(kpi.done)} tone="green" />
      </KpiGrid>

      <div id="send">
        <Card title="ارسال پیامک «موجود شد»">
          {!smsApiConfigured() ? (
            <p className="px-5 py-8 text-center text-sm text-ash">برای ارسال پیامک ابتدا SMSIR_API_KEY را در تنظیمات سرور وارد کنید.</p>
          ) : waitingByProduct.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ash">درخواست در انتظاری وجود ندارد.</p>
          ) : (
            <>
              {smsLineNumber() === 0 && (
                <p className="mx-5 mt-4 border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-800">
                  شماره‌ی خط ارسال (SMSIR_LINE_NUMBER) در تنظیمات سرور وارد نشده است؛ ارسال گروهی بدون آن ممکن نیست.
                </p>
              )}
              <BulkSendForm
                action={sendStockSms}
                selector={{
                  name: "productId",
                  label: "محصول موجودشده",
                  placeholder: "یک محصول انتخاب کنید…",
                  defaultValue: one(sp.product) ?? "",
                  options: waitingByProduct.map((p) => ({
                    value: String(p.id),
                    label: `${p.name} — ${toFa(p.n)} نفر منتظر — ${p.isActive && p.stock > 0 ? "موجود" : "هنوز ناموجود"}`,
                    text: `${p.name} که منتظرش بودید دوباره موجود شد.\n${siteUrl()}/product/${p.slug}`,
                  })),
                }}
                confirmMessage="پیامک برای همه‌ی شماره‌های در انتظارِ این محصول ارسال می‌شود. ادامه می‌دهید؟"
                sendLabel="ارسال پیامک به درخواست‌دهندگان"
              />
            </>
          )}
        </Card>
      </div>

      {waitingByProduct.length > 0 && (
        <Card title="محصولات با بیشترین درخواست در انتظار">
          <div className="overflow-x-auto">
            <table className="admin-table w-full">
              <thead><tr><th>محصول</th><th>درخواست در انتظار</th><th>وضعیت محصول</th><th /></tr></thead>
              <tbody>
                {waitingByProduct.slice(0, 8).map((p) => {
                  const ok = p.isActive && p.stock > 0;
                  return (
                    <tr key={p.id}>
                      <td><Link href={`/admin/products/${p.id}`} className="font-medium hover:underline">{p.name}</Link></td>
                      <td>{toFa(p.n)} نفر</td>
                      <td className={`text-xs ${ok ? "text-emerald-700" : "text-red-600"}`}>{ok ? `موجود (${toFa(p.stock)} عدد)` : "ناموجود"}</td>
                      <td className="text-end">
                        <div className="flex items-center justify-end gap-4">
                        {ok && <Link href={`/admin/sms?tab=stock&product=${p.id}#send`} scroll={false} className="text-xs underline hover:text-ink">ارسال پیامک</Link>}
                        <form action={notifyAllForProduct}>
                          <input type="hidden" name="productId" value={p.id} />
                          <ConfirmButton message="همه‌ی درخواست‌های در انتظار این محصول «اطلاع داده شد» شوند؟" className="text-xs underline hover:text-ink">همه را اطلاع داده‌شده کن</ConfirmButton>
                        </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="شماره موبایل یا نام محصول…" />
        <ParamSelect param="status" label="همه‌ی وضعیت‌ها" options={[{ value: "pending", label: "در انتظار اطلاع‌رسانی" }, { value: "notified", label: "اطلاع داده شد" }]} />
        <ParamSelect param="avail" label="وضعیت محصول" options={[{ value: "available", label: "اکنون موجود" }, { value: "unavailable", label: "هنوز ناموجود" }]} />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>محصول</th><th>شماره موبایل</th><th>وضعیت محصول</th><th>وضعیت درخواست</th><th>تاریخ ثبت</th><th /></tr></thead>
            <tbody>
              {rows.map(({ n, p }) => {
                const ok = p.isActive && p.stock > 0;
                return (
                  <tr key={n.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.images[0] && <img src={p.images[0]} alt="" className="h-12 w-10 bg-linen object-cover" />}
                        <div>
                          <Link href={`/admin/products/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                          {p.sku && <p className="text-xs text-mist">{p.sku}</p>}
                        </div>
                      </div>
                    </td>
                    <td dir="ltr" className="text-right"><a href={`tel:${n.phone}`} className="hover:underline">{toFa(n.phone)}</a></td>
                    <td className={`text-xs ${ok ? "text-emerald-700" : "text-red-600"}`}>{ok ? `موجود (${toFa(p.stock)} عدد)` : "ناموجود"}</td>
                    <td className="text-xs">
                      {n.notifiedAt ? (
                        <span className="text-emerald-700">اطلاع داده شد<span className="block text-mist">{formatDateTime(n.notifiedAt)}</span></span>
                      ) : (
                        <span className={ok ? "font-medium text-amber-700" : "text-ash"}>{ok ? "منتظر خبر (محصول موجود شده)" : "در انتظار موجود شدن"}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs text-ash">{formatDateTime(n.createdAt)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-3">
                        <form action={toggleNotifyRequest}>
                          <input type="hidden" name="id" value={n.id} />
                          <input type="hidden" name="done" value={n.notifiedAt ? "0" : "1"} />
                          <button className="btn btn-outline btn-sm !h-8 !px-3 text-xs">{n.notifiedAt ? "بازگردانی" : "اطلاع دادم"}</button>
                        </form>
                        <form action={deleteNotifyRequest}>
                          <input type="hidden" name="id" value={n.id} />
                          <ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این درخواست حذف شود؟" className="text-xs text-ash hover:text-red-600">حذف</ConfirmButton>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={6} className="py-14 text-center text-ash">درخواستی پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination basePath="/admin/sms" params={sp} page={page} pageCount={pageCount} variant="admin" />
    </div>
  );
}
