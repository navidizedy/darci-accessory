import Link from "next/link";
import { and, count, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { smsLogs } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { BarList, Empty, Kpi, KpiGrid, pct } from "@/components/admin/ReportUI";
import { JalaliDateInput } from "@/components/JalaliDateInput";
import { buildHref } from "@/components/Pagination";
import { formatDateTime, toFa } from "@/lib/format";
import { parseRange } from "@/lib/report";
import { smsApiConfigured, smsGet, smsLineNumber } from "@/lib/sms";
import { DELIVERY_STATE, SMS_KIND_LABEL } from "@/lib/sms-labels";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const VIEWS = [
  { key: "summary", label: "خلاصه‌ی ارسال‌های سایت" },
  { key: "today", label: "ارسال‌های امروز" },
  { key: "archive", label: "ارسال‌های آرشیو" },
  { key: "lookup", label: "پیگیری وضعیت یک پیامک" },
  { key: "rx-today", label: "دریافتی‌های امروز" },
  { key: "rx-archive", label: "دریافتی‌های آرشیو" },
];
const PAGE_SIZE = 20;

type Sent = { messageId?: number; mobile?: number | string; messageText?: string; sendDateTime?: number; lineNumber?: number; cost?: number; deliveryState?: number | null; deliveryDateTime?: number | null };
type Received = { messageText?: string; number?: number; mobile?: number | string; receivedDateTime?: number };

const phoneOf = (m: number | string | undefined) => {
  const s = String(m ?? "");
  return toFa(/^9\d{9}$/.test(s) ? `0${s}` : s);
};
const when = (sec?: number | null) => (sec ? formatDateTime(new Date(sec * 1000)) : "—");

export async function SmsReports({ sp }: { sp: SP }) {
  const view = VIEWS.some((v) => v.key === one(sp.view)) ? (one(sp.view) as string) : "summary";
  const range = parseRange(sp);
  const keep = range.key === "custom" ? `from=${range.fromStr}&to=${range.toStr}` : "";
  const needsApi = view !== "summary";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <Link key={v.key} href={`/admin/reports?tab=sms&view=${v.key}${keep ? `&${keep}` : ""}`} className={`px-3 py-2 text-xs transition-colors ${view === v.key ? "bg-ink text-paper" : "bg-linen text-ash hover:text-ink"}`}>
            {v.label}
          </Link>
        ))}
      </div>

      {(view === "summary" || view === "archive" || view === "rx-archive") && (
        <form method="get" action="/admin/reports" className="flex flex-wrap items-end gap-2 border border-bone bg-white p-4">
          <input type="hidden" name="tab" value="sms" />
          <input type="hidden" name="view" value={view} />
          <label className="text-xs text-ash">
            از تاریخ
            <div className="mt-1 w-36"><JalaliDateInput name="from" defaultValue={range.fromStr} className="block h-9 w-full border border-bone bg-white px-2 text-sm outline-none focus:border-ink" /></div>
          </label>
          <label className="text-xs text-ash">
            تا تاریخ
            <div className="mt-1 w-36"><JalaliDateInput name="to" defaultValue={range.toStr} className="block h-9 w-full border border-bone bg-white px-2 text-sm outline-none focus:border-ink" /></div>
          </label>
          <button className="btn btn-sm !h-9">اعمال</button>
        </form>
      )}

      {needsApi && !smsApiConfigured() ? (
        <Card><p className="px-5 py-10 text-center text-sm text-ash">برای دریافت گزارش‌ها از sms.ir ابتدا SMSIR_API_KEY را در تنظیمات سرور وارد کنید.</p></Card>
      ) : (
        <>
          {view === "summary" && <Summary range={range} />}
          {view === "today" && <SentList title="ارسال‌های امروز (sms.ir)" path="/v1/send/live" sp={sp} />}
          {view === "archive" && <SentList title="ارسال‌های آرشیوشده (sms.ir)" path="/v1/send/archive" sp={sp} range={range} />}
          {view === "lookup" && <Lookup sp={sp} />}
          {view === "rx-today" && <ReceivedList title="پیامک‌های دریافتیِ امروز" path="/v1/receive/live" sp={sp} />}
          {view === "rx-archive" && <ReceivedList title="پیامک‌های دریافتیِ آرشیوشده" path="/v1/receive/archive" sp={sp} range={range} />}
        </>
      )}
    </div>
  );
}

/* ---- خلاصه از سوابق سایت ---- */
async function Summary({ range }: { range: ReturnType<typeof parseRange> }) {
  const inRange = and(gte(smsLogs.createdAt, range.from), lt(smsLogs.createdAt, range.to));
  const rows = await db
    .select({
      kind: smsLogs.kind,
      ok: sql<number>`count(*) filter (where ${smsLogs.status} in ('accepted', 'delivered'))`.mapWith(Number),
      bad: sql<number>`count(*) filter (where ${smsLogs.status} = 'failed')`.mapWith(Number),
      unk: sql<number>`count(*) filter (where ${smsLogs.status} = 'unknown')`.mapWith(Number),
      wait: sql<number>`count(*) filter (where ${smsLogs.status} in ('pending', 'processing'))`.mapWith(Number),
      dlv: sql<number>`count(*) filter (where ${smsLogs.status} = 'delivered')`.mapWith(Number),
    })
    .from(smsLogs)
    .where(inRange)
    .groupBy(smsLogs.kind);
  const [{ n: uniq }] = await db.select({ n: count(sql`distinct ${smsLogs.phone}`) }).from(smsLogs).where(and(inRange, sql`${smsLogs.status} in ('accepted', 'delivered')`));
  const ok = rows.reduce((s, r) => s + r.ok, 0);
  const bad = rows.reduce((s, r) => s + r.bad, 0);
  const unk = rows.reduce((s, r) => s + r.unk, 0);
  const wait = rows.reduce((s, r) => s + r.wait, 0);
  const dlv = rows.reduce((s, r) => s + r.dlv, 0);
  const total = ok + bad + unk + wait;
  return (
    <>
      <KpiGrid>
        <Kpi label="کل پیامک‌های ثبت‌شده" value={toFa(total)} sub={wait ? `${toFa(wait)} در صف/در حال ارسال` : undefined} />
        <Kpi label="پذیرفته‌شده توسط sms.ir" value={toFa(ok)} sub={`${pct(ok, total)} · ${toFa(dlv)} تحویل‌شده به گوشی`} tone="green" />
        <Kpi label="ناموفق / نامشخص" value={`${toFa(bad)} / ${toFa(unk)}`} tone={bad || unk ? "red" : undefined} sub="علت هر مورد در «مدیریت پیامک‌ها ← سوابق»" />
        <Kpi label="شماره‌های منحصربه‌فرد" value={toFa(uniq)} />
      </KpiGrid>
      <Card title="ارسال به تفکیک نوع پیامک">
        {rows.length === 0 ? <Empty /> : (
          <BarList unit="پیامک" rows={rows.map((r) => ({ label: SMS_KIND_LABEL[r.kind] ?? r.kind, value: r.ok + r.bad + r.unk + r.wait, extras: [`${toFa(r.ok)} پذیرفته`, `${toFa(r.bad)} ناموفق`, `${toFa(r.unk)} نامشخص`] }))} />
        )}
      </Card>
      <p className="text-xs text-ash">این بخش از سوابق ثبت‌شده در سایت ساخته می‌شود. «پذیرفته‌شده» یعنی sms.ir درخواست را پذیرفته (نه لزوماً رسیدن به گوشی)؛ «نامشخص» یعنی نتیجه‌ی ارسال معلوم نشده (مثلاً Timeout) و بدون بررسی گزارش sms.ir دوباره ارسال نمی‌شود.</p>
    </>
  );
}

function Pager({ sp, page, hasNext }: { sp: SP; page: number; hasNext: boolean }) {
  if (page <= 1 && !hasNext) return null;
  const href = (p: number) => buildHref("/admin/reports", sp, { page: p <= 1 ? undefined : String(p) });
  return (
    <div className="flex items-center justify-center gap-3 text-sm">
      {page > 1 && <Link href={href(page - 1)} className="btn btn-outline btn-sm">صفحه‌ی قبل</Link>}
      <span className="text-ash">صفحه {toFa(page)}</span>
      {hasNext && <Link href={href(page + 1)} className="btn btn-outline btn-sm">صفحه‌ی بعد</Link>}
    </div>
  );
}

function Failure({ error }: { error: string }) {
  return <Card><p className="px-5 py-10 text-center text-sm text-red-600">{error}</p></Card>;
}

async function SentList({ title, path, sp, range }: { title: string; path: string; sp: SP; range?: ReturnType<typeof parseRange> }) {
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const r = await smsGet<Sent[]>(path, {
    pageNumber: page,
    pageSize: PAGE_SIZE,
    fromDate: range ? Math.floor(range.from.getTime() / 1000) : undefined,
    toDate: range ? Math.floor(range.to.getTime() / 1000) : undefined,
  });
  if (!r.ok) return <Failure error={r.error} />;
  const list = Array.isArray(r.data) ? r.data : [];
  return (
    <>
      <Card title={title}>
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>شناسه‌ی پیام</th><th>موبایل</th><th>متن پیام</th><th>زمان ارسال</th><th>وضعیت تحویل</th><th>هزینه</th></tr></thead>
            <tbody>
              {list.map((m, i) => {
                const [label, tone] = m.deliveryState ? (DELIVERY_STATE[m.deliveryState] ?? ["—", "text-ash"]) : ["در انتظار گزارش", "text-ash"];
                return (
                  <tr key={`${m.messageId}-${i}`}>
                    <td dir="ltr" className="text-right text-xs">{toFa(m.messageId)}</td>
                    <td dir="ltr" className="text-right text-xs">{phoneOf(m.mobile)}</td>
                    <td className="max-w-sm text-xs leading-6">{m.messageText}</td>
                    <td className="whitespace-nowrap text-xs text-ash">{when(m.sendDateTime)}</td>
                    <td className={`whitespace-nowrap text-xs ${tone}`}>{label}{m.deliveryDateTime ? <span className="block text-mist">{when(m.deliveryDateTime)}</span> : null}</td>
                    <td className="text-xs">{m.cost != null ? toFa(m.cost) : "—"}</td>
                  </tr>
                );
              })}
              {list.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-ash">پیامکی پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <Pager sp={sp} page={page} hasNext={list.length >= PAGE_SIZE} />
    </>
  );
}

async function ReceivedList({ title, path, sp, range }: { title: string; path: string; sp: SP; range?: ReturnType<typeof parseRange> }) {
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const r = await smsGet<Received[]>(path, {
    pageNumber: page,
    pageSize: PAGE_SIZE,
    fromDate: range ? Math.floor(range.from.getTime() / 1000) : undefined,
    toDate: range ? Math.floor(range.to.getTime() / 1000) : undefined,
  });
  if (!r.ok) return <Failure error={r.error} />;
  const list = Array.isArray(r.data) ? r.data : [];
  return (
    <>
      <Card title={title}>
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>فرستنده</th><th>خط دریافت‌کننده</th><th>متن پیام</th><th>زمان دریافت</th></tr></thead>
            <tbody>
              {list.map((m, i) => (
                <tr key={i}>
                  <td dir="ltr" className="text-right text-xs">{phoneOf(m.mobile)}</td>
                  <td dir="ltr" className="text-right text-xs">{toFa(m.number ?? "")}</td>
                  <td className="max-w-md text-xs leading-6">{m.messageText}</td>
                  <td className="whitespace-nowrap text-xs text-ash">{when(m.receivedDateTime)}</td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={4} className="py-10 text-center text-ash">پیامک دریافتی‌ای پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      {smsLineNumber() === 0 && <p className="text-xs text-ash">پیامک‌های دریافتی فقط برای خط‌های اختصاصی شما ثبت می‌شود.</p>}
      <Pager sp={sp} page={page} hasNext={list.length >= PAGE_SIZE} />
    </>
  );
}

async function Lookup({ sp }: { sp: SP }) {
  const id = (one(sp.id) ?? "").replace(/\D/g, "");
  const r = id ? await smsGet<Sent>(`/v1/send/${id}`) : null;
  const m = r?.ok ? r.data : null;
  const state = m?.deliveryState ? (DELIVERY_STATE[m.deliveryState] ?? ["—", "text-ash"]) : ["در انتظار گزارش", "text-ash"];
  return (
    <>
      <form method="get" action="/admin/reports" className="flex flex-wrap items-end gap-2 border border-bone bg-white p-4">
        <input type="hidden" name="tab" value="sms" />
        <input type="hidden" name="view" value="lookup" />
        <label className="text-xs text-ash">
          شناسه‌ی پیام (از «مدیریت پیامک‌ها ← سوابق»)
          <input name="id" defaultValue={id} dir="ltr" inputMode="numeric" className="mt-1 block h-9 w-56 border border-bone bg-white px-2 text-sm outline-none focus:border-ink" />
        </label>
        <button className="btn btn-sm !h-9">پیگیری</button>
      </form>
      {r && !r.ok && <Failure error={r.error} />}
      {m && (
        <Card title={`پیامک ${toFa(m.messageId ?? id)}`}>
          <dl className="grid gap-x-8 gap-y-3 p-5 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-ash">موبایل</dt><dd dir="ltr" className="text-right">{phoneOf(m.mobile)}</dd></div>
            <div><dt className="text-xs text-ash">وضعیت تحویل</dt><dd className={state[1]}>{state[0]}</dd></div>
            <div><dt className="text-xs text-ash">زمان ارسال</dt><dd>{when(m.sendDateTime)}</dd></div>
            <div><dt className="text-xs text-ash">زمان تحویل</dt><dd>{when(m.deliveryDateTime)}</dd></div>
            <div><dt className="text-xs text-ash">خط ارسال</dt><dd dir="ltr" className="text-right">{toFa(m.lineNumber ?? "")}</dd></div>
            <div><dt className="text-xs text-ash">هزینه</dt><dd>{m.cost != null ? toFa(m.cost) : "—"}</dd></div>
            <div className="sm:col-span-2"><dt className="text-xs text-ash">متن پیام</dt><dd className="leading-7">{m.messageText}</dd></div>
          </dl>
        </Card>
      )}
    </>
  );
}
