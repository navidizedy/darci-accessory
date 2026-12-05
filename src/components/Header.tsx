"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useShop } from "./CartProvider";
import { IconMenu, IconClose } from "./Icons";
import { toFa } from "@/lib/format";

type Props = {
  shopName: string;
  logoUrl: string;
  announcement: string;
  announcementLink: string;
  announcementBg?: string;
  announcementColor?: string;
  instagram: string;
  user: { name: string; isAdmin?: boolean } | null;
};

const svg = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/* آیکن‌های نوار پایین موبایل (همان آیکن‌های ورنا شاپ) */
const BbShop = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...svg}><path d="M4.6 7.4h14.8l-1.1 11.4a2 2 0 0 1-2 1.8H7.7a2 2 0 0 1-2-1.8L4.6 7.4Z" /><path d="M8.8 7.4V5.8a3.2 3.2 0 0 1 6.4 0v1.6" /></svg>
);
const BbCart = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...svg}><path d="M2.8 4h2.4l2.3 10.6a1.8 1.8 0 0 0 1.8 1.4h8.1a1.8 1.8 0 0 0 1.8-1.4L21 8H6" /><circle cx="9.5" cy="19.5" r="1.6" /><circle cx="17.5" cy="19.5" r="1.6" /></svg>
);
const BbHome = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...svg}><path d="M3.6 10.8 12 3.8l8.4 7" /><path d="M5.8 9.9V20h12.4V9.9" /><path d="M9.8 20v-5.4h4.4V20" /></svg>
);
const BbUser = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...svg}><circle cx="12" cy="8.2" r="3.9" /><path d="M4.6 20.4a7.6 7.6 0 0 1 14.8 0" /></svg>
);
const BbInsta = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M7.8 2.2h8.4a5.6 5.6 0 0 1 5.6 5.6v8.4a5.6 5.6 0 0 1-5.6 5.6H7.8a5.6 5.6 0 0 1-5.6-5.6V7.8a5.6 5.6 0 0 1 5.6-5.6Zm0 1.9A3.7 3.7 0 0 0 4.1 7.8v8.4a3.7 3.7 0 0 0 3.7 3.7h8.4a3.7 3.7 0 0 0 3.7-3.7V7.8a3.7 3.7 0 0 0-3.7-3.7H7.8ZM12 6.9a5.1 5.1 0 1 1 0 10.2 5.1 5.1 0 0 1 0-10.2Zm0 1.9a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Zm5.4-3.05a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z" /></svg>
);

export function Header({ shopName, logoUrl, announcement, announcementLink, announcementBg, announcementColor, instagram, user }: Props) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const { count } = useShop();
  const links = [
    { href: "/shop", label: "فروشگاه" },
    { href: "/articles", label: "مجله" },
    { href: "/about", label: "درباره ما" },
    { href: "/contact", label: "تماس با ما" },
  ];
  const account = user ? (user.isAdmin ? "/admin" : "/panel") : "/login";
  const logo = logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logoUrl} alt={shopName} />
  ) : (
    <span>{shopName}</span>
  );
  const hex = /^#[0-9a-fA-F]{6}$/;
  const topStyle = {
    ...(announcementBg && hex.test(announcementBg) ? { background: announcementBg } : {}),
    ...(announcementColor && hex.test(announcementColor) ? { color: announcementColor } : {}),
  };
  const top = announcement ? (
    announcementLink ? (
      <a href={announcementLink} className="v-topbar" style={topStyle}>{announcement}</a>
    ) : (
      <div className="v-topbar" style={topStyle}>{announcement}</div>
    )
  ) : null;
  const on = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <>
      {top}
      <header className="v-header">
        <div className="v-wrap v-header-in">
          <Link href="/" className="v-logo" aria-label={shopName}>{logo}</Link>
          <nav className="v-nav" aria-label="منوی اصلی">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined}>{l.label}</Link>
            ))}
          </nav>
          <div className="v-actions">
            <Link href="/search" className="v-ibtn" aria-label="جستجو" title="جستجو">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            </Link>
            <Link href="/cart" className="v-ibtn" aria-label="سبد خرید" title="سبد خرید">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14l-1.2 11a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7Z" /><path d="M9 7V5.5a3 3 0 0 1 6 0V7" /></svg>
              {count > 0 && <span className="v-badge">{toFa(count)}</span>}
            </Link>
            {user ? (
              <Link href={account} className="v-ibtn" aria-label={user.isAdmin ? "پنل مدیریت" : "حساب کاربری"} title={user.isAdmin ? "پنل مدیریت" : "حساب کاربری"}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8.2" r="3.9" /><path d="M4.6 20.4a7.6 7.6 0 0 1 14.8 0" /></svg>
              </Link>
            ) : (
              <Link href={account} className="v-hbtn">ورود</Link>
            )}
            <button className="v-ibtn v-burger" aria-label="منو" onClick={() => setOpen(true)}><IconMenu width={19} height={19} /></button>
          </div>
        </div>
      </header>

      <div className={`v-drawer ${open ? "open" : ""}`} aria-hidden={!open}>
        <div className="back" onClick={() => setOpen(false)} />
        <div className="panel" role="dialog" aria-label="منو">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b style={{ fontSize: 18 }}>{shopName}</b>
            <button className="v-ibtn" onClick={() => setOpen(false)} aria-label="بستن"><IconClose width={18} height={18} /></button>
          </div>
          {links.map((l) => <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>)}
          <Link href={account} onClick={() => setOpen(false)}>{user ? (user.isAdmin ? "پنل مدیریت" : "حساب کاربری") : "ورود / ثبت‌نام"}</Link>
        </div>
      </div>

      <nav className="v-bottom" aria-label="ناوبری پایین">
        <Link href="/shop" className={`bb-item ${on("/shop") ? "on" : ""}`}><span className="bb-ic"><BbShop /></span><span className="bb-lbl">فروشگاه</span></Link>
        <Link href="/cart" className={`bb-item ${on("/cart") ? "on" : ""}`}>
          <span className="bb-ic"><BbCart />{count > 0 && <span className="v-badge">{toFa(count)}</span>}</span>
          <span className="bb-lbl">سبد خرید</span>
        </Link>
        <Link href="/" className={`bb-item mid ${path === "/" ? "on" : ""}`}><span className="bb-ic"><BbHome /></span><span className="bb-lbl">خانه</span></Link>
        <Link href={account} className={`bb-item ${on("/panel") || on("/login") ? "on" : ""}`}><span className="bb-ic"><BbUser /></span><span className="bb-lbl">حساب کاربری</span></Link>
        {instagram && <a href={`https://instagram.com/${instagram}`} target="_blank" rel="noopener noreferrer" className="bb-item"><span className="bb-ic"><BbInsta /></span><span className="bb-lbl">اینستاگرام ما</span></a>}
      </nav>
    </>
  );
}
