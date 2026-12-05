import type { Metadata } from "next";
import { getSettings } from "@/lib/queries";
import { Card } from "@/components/admin/AdminUI";
import { SettingsForm } from "@/components/admin/Forms";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "تنظیمات" };

export default async function AdminSettings() {
  await requireAdmin();
  const s = await getSettings();
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-light">تنظیمات فروشگاه</h1>
        <p className="mt-1 text-sm text-ash">هویت سایت، لوگو، نوار اعلان، اطلاعات تماس و صفحات متنی</p>
      </div>
      <Card title="اطلاعات فروشگاه"><SettingsForm values={s} /></Card>
    </div>
  );
}
