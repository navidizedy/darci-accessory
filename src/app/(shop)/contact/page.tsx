import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { InfoPage } from "@/components/InfoPage";
import { IconChat, IconPhone, IconPin } from "@/components/Icons";
import { getSettings } from "@/lib/queries";

export const metadata: Metadata = { title: "تماس با ما" };

const svg = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const IconMail = () => (
  <svg {...svg}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4.5 7.5 7.5 6 7.5-6" /></svg>
);
const IconClock = () => (
  <svg {...svg}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
);

function Item({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="v-ct-card">
      <span className="ic">{icon}</span>
      <div className="tx">
        <h3>{title}</h3>
        {children}
      </div>
    </section>
  );
}

export default async function ContactPage() {
  const s = await getSettings();
  const tel = s.phone.replace(/[^\d+]/g, "");
  return (
    <InfoPage title="تماس با ما" subtitle="هر سؤالی دارید، خوشحال می‌شویم کمکتان کنیم" crumb="تماس با ما" wide>
      <div className="v-ct">
        <div className="v-ct-grid">
          {s.phone && (
            <Item icon={<IconPhone width={22} height={22} />} title="تلفن تماس">
              <a href={`tel:${tel}`}><bdi dir="ltr">{s.phone}</bdi></a>
            </Item>
          )}
          {s.email && (
            <Item icon={<IconMail />} title="ایمیل">
              <a href={`mailto:${s.email}`}><bdi dir="ltr">{s.email}</bdi></a>
            </Item>
          )}
          {s.address && (
            <Item icon={<IconPin width={22} height={22} />} title="نشانی">
              <p>{s.address}</p>
            </Item>
          )}
          {s.workHours && (
            <Item icon={<IconClock />} title="ساعت پاسخگویی">
              <p>{s.workHours}</p>
            </Item>
          )}
          {!s.phone && !s.email && !s.address && !s.workHours && (
            <p className="v-empty" style={{ gridColumn: "1 / -1", padding: 20 }}>اطلاعات تماس هنوز ثبت نشده است. برای ارتباط با ما از تیکت پشتیبانی استفاده کنید.</p>
          )}
        </div>

        <div className="v-ct-side">
          <section className="v-ct-cta">
            <span className="ic"><IconChat width={26} height={26} /></span>
            <h3>سؤال درباره سفارش دارید؟</h3>
            <p>سریع‌ترین راه برای دریافت پاسخ، ثبت تیکت پشتیبانی است.</p>
            <Link href="/panel/tickets" className="v-btn">ثبت تیکت پشتیبانی</Link>
          </section>
        </div>
      </div>
    </InfoPage>
  );
}
