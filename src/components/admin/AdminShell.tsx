"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  IconBox,
  IconChat,
  IconEdit,
  IconClose,
  IconGrid,
  IconHome,
  IconLogout,
  IconMenu,
  IconSettings,
  IconStar,
  IconCrown,
  IconStory,
  IconTag,
  IconBag,
  IconUsers,
  IconChart,
  IconWarehouse,
  IconCard,
  IconBell,
} from "../Icons";
import { toFa } from "@/lib/format";
import { LogoutForm } from "../LogoutForm";

type Badges = { orders: number; tickets: number; reviews: number; inventory: number; notify: number };

type NavItem = { href: string; label: string; icon: typeof IconHome; exact?: boolean; badge?: keyof Badges };
const NAV: { title?: string; items: NavItem[] }[] = [
  { items: [{ href: "/admin", label: "داشبورد", icon: IconHome, exact: true }] },
  {
    title: "فروش",
    items: [
      { href: "/admin/orders", label: "سفارش‌ها", icon: IconBag, badge: "orders" },
      { href: "/admin/payments", label: "پرداخت‌ها", icon: IconCard },
      { href: "/admin/coupons", label: "کدهای تخفیف", icon: IconTag },
      { href: "/admin/club", label: "کلاب مشتریان", icon: IconCrown },
    ],
  },
  {
    title: "کاتالوگ و انبار",
    items: [
      { href: "/admin/products", label: "محصولات", icon: IconBox },
      { href: "/admin/categories", label: "دسته‌بندی‌ها", icon: IconGrid },
      { href: "/admin/inventory", label: "انبار", icon: IconWarehouse, badge: "inventory" },
    ],
  },
  {
    title: "مشتریان",
    items: [
      { href: "/admin/users", label: "کاربران", icon: IconUsers },
      { href: "/admin/reviews", label: "دیدگاه‌ها", icon: IconStar, badge: "reviews" },
      { href: "/admin/tickets", label: "تیکت‌ها", icon: IconChat, badge: "tickets" },
      { href: "/admin/sms", label: "مدیریت پیامک‌ها", icon: IconBell, badge: "notify" },
          ],
  },
  {
    title: "محتوا",
    items: [
      { href: "/admin/banners", label: "اسلایدر و بنرها", icon: IconGrid },
      { href: "/admin/stories", label: "استوری‌ها", icon: IconStory },
      { href: "/admin/articles", label: "مقالات مجله", icon: IconEdit },
    ],
  },
  { title: "تحلیل", items: [{ href: "/admin/reports", label: "گزارش‌ها", icon: IconChart }] },
  { title: "سیستم", items: [{ href: "/admin/settings", label: "تنظیمات", icon: IconSettings }] },
];

// فقط برای مالک سیستم نمایش داده می‌شود (کنترل واقعی دسترسی در سرور انجام می‌شود، نه اینجا)
const OWNER_NAV: { title?: string; items: NavItem[] } = {
  title: "مالکیت سیستم",
  items: [
    { href: "/admin/admins", label: "مدیریت مدیران", icon: IconCrown, exact: true },
    { href: "/admin/admins/activity", label: "فعالیت مدیران", icon: IconChart },
  ],
};

export function AdminShell({ children, badges, userName, isSuperAdmin = false }: { children: ReactNode; badges: Badges; userName: string; isSuperAdmin?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
  }, [pathname]);

  const nav = (
    <nav className="flex flex-col gap-0.5 px-3">
      {(isSuperAdmin ? [...NAV, OWNER_NAV] : NAV).map((g, gi) => (
        <div key={gi} className="flex flex-col gap-0.5">
          {g.title && <p className="mb-1 mt-5 px-3 text-[0.65rem] tracking-wide text-mist/70">{g.title}</p>}
          {g.items.map((n) => {
            const active = n.exact ? pathname === n.href : pathname.startsWith(n.href);
            const count = n.badge ? badges[n.badge] : 0;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`group relative flex items-center gap-3 px-3 py-2.5 text-sm transition-colors duration-300 ${
                  active ? "bg-paper text-ink" : "text-mist hover:bg-white/5 hover:text-paper"
                }`}
              >
                <n.icon width={19} height={19} />
                <span className="flex-1">{n.label}</span>
                {count > 0 && (
                  <span className={`min-w-5 px-1.5 text-center text-[0.65rem] ${active ? "bg-ink text-paper" : "bg-paper text-ink"}`}>
                    {toFa(count)}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const renderSide = (closable: boolean) => (
    <div className="relative flex h-full flex-col bg-ink py-6 text-paper">
      {closable && (
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="بستن منو"
          className="absolute left-3 top-4 z-10 flex h-9 w-9 items-center justify-center text-mist transition-colors hover:bg-white/10 hover:text-paper"
        >
          <IconClose width={20} height={20} />
        </button>
      )}
      <Link href="/admin" className="mb-8 block px-6">
        <span className="font-display text-2xl tracking-[0.4em]">DARCI</span>
        <span className="mt-1 block text-[0.6rem] tracking-[0.4em] text-mist">ADMIN PANEL</span>
      </Link>
      <div className="flex-1 overflow-y-auto">{nav}</div>
      <div className="mt-6 space-y-1 border-t border-white/10 px-3 pt-4 text-sm">
        <Link href="/" className="flex items-center gap-3 px-3 py-2.5 text-mist transition-colors hover:text-paper">
          <IconHome width={19} height={19} /> مشاهده فروشگاه
        </Link>
        <LogoutForm>
          <button className="flex w-full items-center gap-3 px-3 py-2.5 text-mist transition-colors hover:text-paper">
            <IconLogout width={19} height={19} /> خروج
          </button>
        </LogoutForm>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f4f3f0] text-ink">
      <aside className="fixed inset-y-0 right-0 z-40 hidden w-64 lg:block">{renderSide(false)}</aside>

      <div className={`fixed inset-0 z-50 lg:hidden ${open ? "" : "pointer-events-none"}`}>
        <div onClick={() => setOpen(false)} className={`absolute inset-0 bg-black/50 transition-opacity duration-500 ${open ? "opacity-100" : "opacity-0"}`} />
        <div className={`absolute inset-y-0 right-0 w-72 transition-transform duration-500 ease-lux ${open ? "translate-x-0" : "translate-x-full"}`}>
          {renderSide(true)}
        </div>
      </div>

      <div className="lg:ps-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-bone bg-[#f4f3f0]/90 px-5 backdrop-blur-md lg:px-8">
          <button onClick={() => setOpen(true)} className="p-2 lg:hidden" aria-label="منو">
            {open ? <IconClose /> : <IconMenu />}
          </button>
          <p className="hidden text-sm text-ash lg:block">خوش آمدید، {userName}</p>
          <Link href="/" className="link-u text-sm">مشاهده فروشگاه</Link>
        </header>
        <main className="page-in p-5 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
