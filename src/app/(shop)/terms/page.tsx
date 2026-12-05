import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";
import { Prose } from "@/components/Prose";
import { getSettings } from "@/lib/queries";

export const metadata: Metadata = { title: "قوانین و مقررات" };

export default async function Page() {
  const s = await getSettings();
  return (
    <InfoPage title="قوانین و مقررات" subtitle="شرایط استفاده از سایت، ثبت سفارش، ارسال، لغو و مرجوعی" crumb="قوانین و مقررات">
      <div className="v-box v-doc"><Prose text={s.termsText} /></div>
    </InfoPage>
  );
}
