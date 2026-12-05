import { Card } from "@/components/admin/AdminUI";
import { Kpi, KpiGrid } from "@/components/admin/ReportUI";
import { RefreshButton } from "@/components/admin/SmsParts";
import { refreshSmsTemplates } from "@/app/actions/sms";
import { autoVarFor, VAR_LABELS, type VarKey } from "@/lib/sms-vars";
import { getCredit, listTemplates, smsApiConfigured } from "@/lib/sms";
import { formatNumber, toFa } from "@/lib/format";

const ALL_CTX: VarKey[] = ["code", "name", "order", "total", "count", "tracking", "product", "link", "date", "site"];

/** اعتبار پیامک: فقط عدد (در صورت اعشار تا دو رقم) */
const formatCredit = (n: number) => (Number.isInteger(n) ? formatNumber(n) : toFa(n.toFixed(2)));

export async function Overview() {
  const configured = smsApiConfigured();
  const [credit, tpls] = configured ? await Promise.all([getCredit(), listTemplates()]) : [null, null];
  const list = tpls?.ok ? tpls.data : [];

  return (
    <div className="space-y-6">
      <KpiGrid cols={3}>
        <Kpi label="اتصال به sms.ir" value={configured ? (credit?.ok ? "برقرار" : "خطا") : "تنظیم نشده"} tone={configured ? (credit?.ok ? "green" : "red") : "amber"} sub={configured ? (credit && !credit.ok ? credit.error : "کلید وب‌سرویس ثبت شده است") : "SMSIR_API_KEY را در تنظیمات سرور وارد کنید"} />
        <Kpi label="اعتبار پیامک" value={credit?.ok ? formatCredit(credit.data) : "—"} />
        <Kpi label="قالب‌های پنل" value={tpls?.ok ? toFa(list.length) : "—"} sub={tpls && !tpls.ok ? tpls.error : undefined} />
      </KpiGrid>

      <Card
        title="قالب‌های ساخته‌شده در پنل sms.ir"
        action={
          configured ? (
            <form action={refreshSmsTemplates}>
              <RefreshButton />
            </form>
          ) : undefined
        }
      >
        {!configured ? (
          <p className="px-5 py-8 text-center text-sm text-ash">پس از ثبت SMSIR_API_KEY لیست قالب‌ها اینجا نمایش داده می‌شود.</p>
        ) : !tpls?.ok ? (
          <p className="px-5 py-8 text-center text-sm text-red-600">{tpls?.error}</p>
        ) : list.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ash">هنوز قالبی در پنل ندارید. در sms.ir از بخش «ارسال پیامک ← ارسال سریع» قالب بسازید.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full">
              <thead><tr><th>شناسه</th><th>عنوان</th><th>متن قالب</th><th>پارامترها</th></tr></thead>
              <tbody>
                {list.map((t) => (
                  <tr key={t.id}>
                    <td className="font-medium">{toFa(t.id)}</td>
                    <td>
                      {t.title || "—"}
                      {t.rejectionReason && <span className="block text-xs text-red-600">{t.rejectionReason}</span>}
                    </td>
                    <td className="max-w-md whitespace-pre-line text-xs leading-6 text-ash">{t.text}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5" dir="ltr">
                        {t.params.length === 0 && <span className="text-xs text-mist">—</span>}
                        {t.params.map((p) => {
                          const a = autoVarFor(p, ALL_CTX);
                          return (
                            <span key={p} className={`px-2 py-0.5 text-[0.7rem] ${a ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`} title={a ? `خودکار: ${VAR_LABELS[a]}` : "هنگام ارسال گروهی باید وارد شود"}>
                              #{p}#
                            </span>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
