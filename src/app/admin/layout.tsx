import type { ReactNode } from "react";
import type { Metadata } from "next";
import { and, count, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { orders, products, reviews, stockNotifications, tickets } from "@/db/schema";
import { LOW_STOCK } from "@/lib/stock";
import { requireAdmin } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/roles";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "پنل مدیریت", template: "%s | پنل مدیریت دارسی" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireAdmin();
  const [[o], [m], [r], [inv], [nt]] = await Promise.all([
    db.select({ n: count() }).from(orders).where(inArray(orders.status, ["pending", "processing"])),
    db.select({ n: count() }).from(tickets).where(eq(tickets.status, "open")),
    db.select({ n: count() }).from(reviews).where(eq(reviews.approved, false)),
    db.select({ n: count() }).from(products).where(lte(products.stock, LOW_STOCK)),
    // درخواست‌های بی‌پاسخ برای محصولاتی که دوباره موجود شده‌اند و باید به مشتری خبر داده شود
    db
      .select({ n: count() })
      .from(stockNotifications)
      .innerJoin(products, eq(products.id, stockNotifications.productId))
      .where(and(isNull(stockNotifications.notifiedAt), eq(products.isActive, true), gt(products.stock, 0))),
  ]);
  return (
    <AdminShell userName={user.name} isSuperAdmin={isSuperAdmin(user.role)} badges={{ orders: o.n, tickets: m.n, reviews: r.n, inventory: inv.n, notify: nt.n }}>
      {children}
    </AdminShell>
  );
}
