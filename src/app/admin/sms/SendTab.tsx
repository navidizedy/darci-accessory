import { Card } from "@/components/admin/AdminUI";
import { Kpi, KpiGrid } from "@/components/admin/ReportUI";
import { BulkSendForm } from "@/components/admin/SmsParts";
import { sendBroadcast } from "@/app/actions/sms";
import { smsApiConfigured, smsLineNumber } from "@/lib/sms";
import { audienceStats } from "@/lib/sms-campaign";
import { toFa } from "@/lib/format";

export async function SendTab() {
  if (!smsApiConfigured()) {
    return <Card><p className="px-5 py-10 text-center text-sm text-ash">برای ارسال پیامک ابتدا SMSIR_API_KEY را در تنظیمات سرور وارد کنید.</p></Card>;
  }
  const { all, buyers } = await audienceStats();

  return (
    <div className="space-y-6">
      <KpiGrid>
        <Kpi label="گیرندگان «همه‌ی کاربران»" value={toFa(all.eligible)} sub="دارای موبایل معتبر، مسدود نشده" tone="green" />
        <Kpi label="گیرندگان «مشتریان دارای خرید»" value={toFa(buyers.eligible)} sub="حداقل یک سفارش پرداخت‌شده" tone="green" />
        <Kpi label="انصراف از پیامک تبلیغاتی" value={toFa(all.optedOut)} sub="هرگز پیامک گروهی نمی‌گیرند" tone={all.optedOut ? "amber" : undefined} />
        <Kpi label="کاربران مسدود" value={toFa(all.blocked)} sub="از ارسال حذف می‌شوند" />
      </KpiGrid>

      <Card title="ارسال پیامک گروهی (کد تخفیف، جشنواره و …)">
        <p className="px-5 pt-4 text-xs leading-6 text-ash">
          متن پیام را بنویسید و گیرندگان را انتخاب کنید؛ پیامک با متد «ارسال گروهی» sms.ir (بدون قالب، در دسته‌های ۱۰۰تایی) فرستاده می‌شود. کاربرانی که دریافت پیامک تبلیغاتی را لغو کرده‌اند یا مسدودند به‌طور خودکار حذف می‌شوند.
          ارسال در پس‌زمینه انجام می‌شود و نتیجه‌ی آن در تب «سوابق ارسال» ثبت می‌شود.
        </p>
        {smsLineNumber() === 0 && (
          <p className="mx-5 mt-4 border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-800">
            شماره‌ی خط ارسال (SMSIR_LINE_NUMBER) در تنظیمات سرور وارد نشده است؛ ارسال گروهی بدون آن ممکن نیست.
          </p>
        )}
        <BulkSendForm
          action={sendBroadcast}
          allowSchedule
          confirmMessage="پیامک برای همه‌ی گیرندگان مجازِ این گروه ارسال می‌شود و برگشت‌پذیر نیست. ادامه می‌دهید؟"
          sendLabel="شروع ارسال گروهی"
        >
          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-xs text-ash">گیرندگان</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="audience" value="all" defaultChecked /> همه‌ی کاربران ({toFa(all.eligible)} نفر)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="audience" value="buyers" /> فقط کاربرانی که از سایت خرید داشته‌اند ({toFa(buyers.eligible)} نفر)
            </label>
          </fieldset>
        </BulkSendForm>
      </Card>
    </div>
  );
}
