import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";
import { Prose } from "@/components/Prose";
import { getSettings } from "@/lib/queries";

export const metadata: Metadata = { title: "درباره ما" };

export default async function AboutPage() {
  const s = await getSettings();
  return (
    <InfoPage title={`درباره ${s.shopName}`} subtitle={s.tagline} crumb="درباره ما">
      <div className="v-box v-doc"><Prose text={s.aboutText} /></div>
    </InfoPage>
  );
}
