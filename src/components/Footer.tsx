import Link from "next/link";
import { IconInstagram, IconPhone, IconTelegram } from "./Icons";
import type { ShopSettings } from "@/lib/queries";

/** نشان‌های اعتماد (اینماد و …). بعد از دریافت، هر مورد را اینجا اضافه کنید؛ تا آن زمان جایگاه خالی نمایش داده می‌شود. */
const TRUST_BADGES: { name: string; href: string; image: string }[] = [];

export function Footer({ s, categories }: { s: ShopSettings; categories: { name: string; slug: string }[] }) {
  return (
    <footer className="v-footer">
      <div className="v-wrap">
        <div className="v-fg">
          <div>
            <h4 style={{ fontSize: 20 }}>{s.shopName}</h4>
            <p>{s.footerText}</p>
            {(s.phone || s.email) && (
              <ul>
                {s.phone && <li><a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><IconPhone width={15} height={15} />{s.phone}</a></li>}
                {s.email && <li dir="ltr" style={{ textAlign: "right" }}><a href={`mailto:${s.email}`}>{s.email}</a></li>}
              </ul>
            )}
            {(s.instagram || s.telegram) && (
              <div className="v-soc" style={{ marginTop: 12 }}>
                {s.instagram && <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener noreferrer" aria-label="اینستاگرام"><IconInstagram width={18} height={18} /></a>}
                {s.telegram && <a href={`https://t.me/${s.telegram}`} target="_blank" rel="noopener noreferrer" aria-label="تلگرام"><IconTelegram width={18} height={18} /></a>}
              </div>
            )}
          </div>
          <div>
            <h4>دسته‌بندی‌ها</h4>
            {categories.length > 0
              ? <ul>{categories.map((c) => <li key={c.slug}><Link href={`/shop/${encodeURIComponent(c.slug)}`}>{c.name}</Link></li>)}</ul>
              : <p>هنوز دسته‌بندی‌ای ثبت نشده است.</p>}
          </div>
          <div>
            <h4>دسترسی سریع</h4>
            <ul>
              <li><Link href="/terms">قوانین و مقررات</Link></li>
              <li><Link href="/privacy">حریم خصوصی</Link></li>
              <li><Link href="/contact">تماس با ما</Link></li>
              <li><Link href="/articles">مجله</Link></li>
            </ul>
          </div>
          <div>
            <h4>نشان‌های اعتماد</h4>
            <div className="v-trustrow">
              {TRUST_BADGES.length > 0
                ? TRUST_BADGES.map((b) => (
                    <a key={b.name} href={b.href} className="v-trustbox" target="_blank" rel="noopener noreferrer" title={b.name}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={b.image} alt={b.name} loading="lazy" />
                    </a>
                  ))
                : <span className="v-trustbox">جایگاه نماد اعتماد</span>}
            </div>
          </div>
        </div>
        <div className="v-copy v-copyrow">
          <span>© تمامی حقوق اعم از تصاویر، مقالات و… متعلق به {s.shopName} می‌باشد.</span>
          <span className="v-credit">
            طراحی شده با ❤️ توسط{" "}
            <a href="https://instagram.com/navidizedy" target="_blank" rel="noopener noreferrer">نوید ایزدی</a>
          </span>
        </div>
      </div>
    </footer>
  );
}
