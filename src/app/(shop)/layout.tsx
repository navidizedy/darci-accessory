import type { ReactNode } from "react";
import "../vr.css";
import { CartProvider } from "@/components/CartProvider";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { getCategories, getSettings } from "@/lib/queries";
import { getSessionUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: { children: ReactNode }) {
  const [settings, categories, user] = await Promise.all([getSettings(), getCategories(), getSessionUser()]);
  const cats = categories.map((c) => ({ name: c.name, slug: c.slug }));
  return (
    <CartProvider>
      <div className="vs">
        <Header
          shopName={settings.shopName}
          logoUrl={settings.logoUrl}
          announcement={settings.announcement}
          announcementLink={settings.announcementLink}
          announcementBg={settings.announcementBg}
          announcementColor={settings.announcementColor}
          instagram={settings.instagram}
          user={user ? { name: user.name, isAdmin: isStaff(user.role) } : null}
        />
        <main>{children}</main>
        <Footer s={settings} categories={cats} />
      </div>
    </CartProvider>
  );
}
