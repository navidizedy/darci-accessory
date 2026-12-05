import { and, count, desc, eq, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { smsCampaigns, smsLogs } from "@/db/schema";
import { Card, ParamSelect } from "@/components/admin/AdminUI";
import { AutoRefresh } from "@/components/admin/SmsParts";
import { Pagination } from "@/components/Pagination";
import { formatDateTime, toFa } from "@/lib/format";
import { CAMPAIGN_STATUS, SMS_KIND_LABEL, SMS_STATUS } from "@/lib/sms-labels";
import { kickSmsQueue } from "@/lib/sms-campaign";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function HistoryTab({ sp }: { sp: SP }) {
  const conds: (SQL | undefined)[] = [];
  const kind = one(sp.kind);
  if (kind && kind in SMS_KIND_LABEL) conds.push(eq(smsLogs.kind, kind));
  const status = one(sp.status);
  if (status && status in SMS_STATUS) conds.push(eq(smsLogs.status, status));
  const where = and(...conds);
  const pageSize = 20;

  const [campaigns, [{ total }]] = await Promise.all([
    db.select().from(smsCampaigns).orderBy(desc(smsCampaigns.id)).limit(10),
    db.select({ total: count() }).from(smsLogs).where(where),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(one(sp.page)) || 1), pageCount);
  const logs = await db.select().from(smsLogs).where(where).orderBy(desc(smsLogs.id)).limit(pageSize).offset((page - 1) * pageSize);
  const running = campaigns.some((c) => c.status === "queued" || c.status === "running");
  // شبکه‌ی ایمنی: تا وقتی ارسالی فعال است و مدیر صفحه را باز دارد، صف حتماً در حال پردازش است (قفل دیتابیس از اجرای هم‌زمان جلوگیری می‌کند)
  if (running) kickSmsQueue();

  return (
    <div className="space-y-6">
      <AutoRefresh active={running} />
      <Card title="ارسال‌های گروهی اخیر">
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>#</th><th>نوع</th><th>متن پیام</th><th>پیشرفت</th><th>وضعیت</th><th>اعتبار مصرفی</th><th>ارسال‌کننده</th><th>زمان</th></tr></thead>
            <tbody>
              {campaigns.map((c) => {
                const [label, tone] = CAMPAIGN_STATUS[c.status] ?? [c.status, "text-ash"];
                const pct = c.total ? Math.round(((c.sent + c.failed + c.unknown) / c.total) * 100) : 100;
                return (
                  <tr key={c.id}>
                    <td>{toFa(c.id)}</td>
                    <td className="text-xs">{c.title || SMS_KIND_LABEL[c.kind]}</td>
                    <td className="max-w-xs whitespace-pre-line text-xs leading-6 text-ash">{c.messageText ? (c.messageText.length > 120 ? `${c.messageText.slice(0, 120)}…` : c.messageText) : c.templateTitle ? `قالب: ${c.templateTitle}` : "—"}</td>
                    <td className="min-w-40 text-xs">
                      <div className="h-1.5 w-full bg-linen"><div className="h-full bg-ink" style={{ width: `${pct}%` }} /></div>
                      <p className="mt-1 text-ash">
                        {toFa(c.sent)} پذیرفته ({toFa(c.delivered)} تحویل) · {toFa(c.failed)} ناموفق · {toFa(c.unknown)} نامشخص · {toFa(Math.max(0, c.total - c.sent - c.failed - c.unknown))} در صف · از {toFa(c.total)}
                        {c.skipped > 0 && <span className="block text-mist">{toFa(c.skipped)} نفر (انصراف/مسدود) حذف شدند</span>}
                      </p>
                    </td>
                    <td className={`whitespace-nowrap text-xs ${tone}`}>
                      {label}
                      {c.scheduledAt && <span className="block text-mist">زمان ارسال: {formatDateTime(c.scheduledAt)}</span>}
                    </td>
                    <td className="text-xs">{c.cost ? toFa(Number.isInteger(c.cost) ? c.cost : c.cost.toFixed(2)) : "—"}</td>
                    <td className="text-xs">{c.createdByName || "—"}</td>
                    <td className="whitespace-nowrap text-xs text-ash">{formatDateTime(c.createdAt)}</td>
                  </tr>
                );
              })}
              {campaigns.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-ash">هنوز ارسال گروهی انجام نشده است.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <ParamSelect param="kind" label="همه‌ی انواع" options={Object.entries(SMS_KIND_LABEL).map(([value, label]) => ({ value, label }))} />
        <ParamSelect param="status" label="همه‌ی وضعیت‌ها" options={Object.entries(SMS_STATUS).map(([value, [label]]) => ({ value, label }))} />
        <p className="text-xs text-ash">{toFa(total)} پیامک ثبت‌شده — وضعیت تحویل به گوشی را در «گزارش‌ها ← پیامک» با شناسه‌ی پیام ببینید.</p>
      </div>

      <Card title="سوابق ارسال پیامک">
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>زمان</th><th>نوع</th><th>موبایل</th><th>قالب</th><th>شناسه‌ی پیام</th><th>اعتبار</th><th>نتیجه</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap text-xs text-ash">{formatDateTime(l.createdAt)}</td>
                  <td className="text-xs">{SMS_KIND_LABEL[l.kind] ?? l.kind}</td>
                  <td dir="ltr" className="text-right text-xs">{toFa(l.phone)}</td>
                  <td className="text-xs">{l.templateId ? toFa(l.templateId) : "—"}</td>
                  <td dir="ltr" className="text-right text-xs">{l.messageId ? toFa(l.messageId) : "—"}</td>
                  <td className="text-xs">{l.cost != null ? toFa(l.cost) : "—"}</td>
                  <td className="text-xs">
                    {(() => {
                      const [label, tone] = SMS_STATUS[l.status] ?? [l.status, "text-ash"];
                      return <span className={tone}>{label}{l.error && (l.status === "failed" || l.status === "unknown") ? ` — ${l.error}` : ""}</span>;
                    })()}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-ash">پیامکی ثبت نشده است.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination basePath="/admin/sms" params={sp} page={page} pageCount={pageCount} variant="admin" />
    </div>
  );
}
