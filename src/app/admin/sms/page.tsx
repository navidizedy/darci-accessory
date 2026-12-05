import type { Metadata } from "next";
import { Tabs } from "@/components/admin/ReportUI";
import { requireAdmin } from "@/lib/auth";
import { Overview } from "./Overview";
import { SendTab } from "./SendTab";
import { StockTab } from "./StockTab";
import { HistoryTab } from "./HistoryTab";

export const metadata: Metadata = { title: "مدیریت پیامک‌ها" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const TABS = [
  { key: "overview", label: "نمای کلی و قالب‌ها" },
  { key: "send", label: "ارسال گروهی" },
  { key: "stock", label: "موجود شد خبرم کن" },
  { key: "history", label: "سوابق ارسال" },
];

export default async function SmsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === one(sp.tab)) ? (one(sp.tab) as string) : "overview";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">مدیریت پیامک‌ها</h1>
        <p className="mt-1 text-sm text-ash">ارسال پیامک با قالب‌های پنل sms.ir — کد ورود و سفارش خودکار، «موجود شد»، و ارسال گروهی (کد تخفیف و …)</p>
      </div>
      <Tabs items={TABS} current={tab} base="/admin/sms" />
      {tab === "overview" && <Overview />}
      {tab === "send" && <SendTab />}
      {tab === "stock" && <StockTab sp={sp} />}
      {tab === "history" && <HistoryTab sp={sp} />}
    </div>
  );
}
