import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";
import { Prose } from "@/components/Prose";
import { getSettings } from "@/lib/queries";

export const metadata: Metadata = { title: "حریم خصوصی" };

export default async function Page() {
  const s = await getSettings();
  return (
    <InfoPage title="حریم خصوصی" subtitle="نحوه جمع‌آوری، استفاده و محافظت از اطلاعات شما" crumb="حریم خصوصی">
      <div className="v-box v-doc"><Prose text={s.privacyText} /></div>
    </InfoPage>
  );
}
