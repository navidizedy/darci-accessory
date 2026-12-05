import { and, desc, eq, gte, ilike, lt, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { categories, orders, products, stockMovements, stockNotifications, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { logAuditSafe } from "@/lib/audit";
import { ROLE_LABEL, isSuperAdmin } from "@/lib/roles";
import { csvResponse, toCsv } from "@/lib/csv";
import { ORDER_STATUSES, PAYMENT_STATUSES, normalizeFa, type OrderStatus } from "@/lib/format";
import { jalaliDateTimeText } from "@/lib/jalali";
import { escapeLike } from "@/lib/queries";
import { shippingLabel } from "@/lib/shipping";
import { MOVEMENT_TYPES } from "@/lib/stock";
import { parseRange, topCustomers, topProducts } from "@/lib/report";

export const dynamic = "force-dynamic";

const fmtDate = (d: Date) => jalaliDateTimeText(d);

export async function GET(req: Request) {
  const me = await requireAdmin();
  await logAuditSafe(me, { action: "admin.exportReport", details: { type: new URL(req.url).searchParams.get("type") ?? "" } });
  const url = new URL(req.url);
  const sp = Object.fromEntries(url.searchParams.entries());
  const type = sp.type ?? "sales";
  const range = parseRange(sp);

  if (type === "sales" || type === "payments" || type === "orders") {
    const conds: (SQL | undefined)[] = [];
    if (type === "orders") {
      // خروجی صفحه‌ی سفارش‌ها: همه‌ی سفارش‌ها با همان فیلترهای جستجو، وضعیت سفارش و وضعیت پرداخت
      const q = sp.q ? normalizeFa(sp.q) : "";
      if (q) {
        const t = `%${escapeLike(q)}%`;
        conds.push(or(ilike(orders.code, t), ilike(orders.customerName, t), ilike(orders.phone, t)));
      }
      if (sp.status && sp.status in ORDER_STATUSES) conds.push(eq(orders.status, sp.status));
      if (sp.pay && sp.pay in PAYMENT_STATUSES) conds.push(eq(orders.paymentStatus, sp.pay));
    } else conds.push(gte(orders.createdAt, range.from), lt(orders.createdAt, range.to));
    const rows = await db
      .select()
      .from(orders)
      .where(and(...conds))
      .orderBy(desc(orders.createdAt))
      .limit(50000);
    return csvResponse(
      type === "payments" ? "payments" : "orders",
      toCsv(
        ["کد سفارش", "تاریخ", "مشتری", "موبایل", "استان", "شهر", "وضعیت سفارش", "وضعیت پرداخت", "تاریخ پرداخت", "جمع کالاها", "تخفیف", "تخفیف کلاب", "کد تخفیف", "شیوه ارسال", "هزینه ارسال", "مبلغ نهایی", "کد رهگیری"],
        rows.map((o) => [
          o.code, fmtDate(o.createdAt), o.customerName, o.phone, o.province, o.city,
          ORDER_STATUSES[o.status as OrderStatus]?.label ?? o.status, PAYMENT_STATUSES[o.paymentStatus] ?? o.paymentStatus,
          o.paidAt ? fmtDate(o.paidAt) : "", o.subtotal, o.discount, o.clubDiscount, o.couponCode, shippingLabel(o.shippingMethod), o.shippingCost, o.total, o.trackingCode,
        ]),
      ),
    );
  }

  if (type === "notify") {
    const rows = await db
      .select({ n: stockNotifications, p: products })
      .from(stockNotifications)
      .innerJoin(products, eq(products.id, stockNotifications.productId))
      .orderBy(desc(stockNotifications.createdAt))
      .limit(50000);
    return csvResponse(
      "notify-requests",
      toCsv(
        ["محصول", "کد محصول", "موبایل", "وضعیت محصول", "وضعیت درخواست", "تاریخ ثبت", "تاریخ اطلاع‌رسانی"],
        rows.map(({ n, p }) => [
          p.name, p.sku, n.phone, p.isActive && p.stock > 0 ? "موجود" : "ناموجود",
          n.notifiedAt ? "اطلاع داده شد" : "در انتظار", fmtDate(n.createdAt), n.notifiedAt ? fmtDate(n.notifiedAt) : "",
        ]),
      ),
    );
  }

  if (type === "products") {
    const rows = await topProducts(range, 5000);
    return csvResponse(
      "products-sales",
      toCsv(["محصول", "تعداد فروش", "تعداد سفارش", "درآمد", "سود"], rows.map((p) => [p.name, p.qty, p.orders, p.revenue, p.profit])),
    );
  }

  if (type === "customers") {
    const rows = await topCustomers(range, 5000);
    return csvResponse(
      "customers",
      toCsv(["مشتری", "موبایل", "تعداد سفارش", "مجموع خرید", "آخرین خرید"], rows.map((c) => [c.name, c.phone, c.n, c.total, fmtDate(c.last)])),
    );
  }

  if (type === "users") {
    // مدیر معمولی فقط مشتری‌ها را می‌بیند؛ اطلاعات مدیران و مالک فقط برای مالک سیستم است
    const rows = await db
      .select()
      .from(users)
      .where(isSuperAdmin(me.role) ? undefined : eq(users.role, "customer"))
      .orderBy(desc(users.createdAt))
      .limit(50000);
    return csvResponse(
      "users",
      toCsv(["نام", "موبایل", "ایمیل", "نقش", "وضعیت", "تاریخ عضویت"], rows.map((u) => [u.name, u.phone, u.email, ROLE_LABEL[u.role] ?? u.role, u.isBlocked ? "مسدود" : "فعال", fmtDate(u.createdAt)])),
    );
  }

  if (type === "inventory") {
    const rows = await db
      .select({ p: products, cat: categories.name })
      .from(products)
      .leftJoin(categories, eq(categories.id, products.categoryId))
      .orderBy(products.name);
    return csvResponse(
      "inventory",
      toCsv(
        ["محصول", "کد محصول", "دسته", "موجودی", "قیمت فروش", "قیمت خرید", "ارزش موجودی (فروش)", "وضعیت"],
        rows.map(({ p, cat }) => {
          const price = p.salePrice ?? p.price;
          return [p.name, p.sku, cat, p.stock, price, p.costPrice, price * p.stock, p.stock <= 0 ? "ناموجود" : p.isActive ? "موجود" : "مخفی"];
        }),
      ),
    );
  }

  if (type === "movements") {
    const rows = await db
      .select({ m: stockMovements, name: products.name })
      .from(stockMovements)
      .innerJoin(products, eq(products.id, stockMovements.productId))
      .where(and(gte(stockMovements.createdAt, range.from), lt(stockMovements.createdAt, range.to)))
      .orderBy(desc(stockMovements.createdAt))
      .limit(50000);
    return csvResponse(
      "stock-movements",
      toCsv(
        ["تاریخ", "محصول", "نوع", "تغییر", "موجودی پس از تغییر", "مرجع", "توضیح"],
        rows.map(({ m, name }) => [fmtDate(m.createdAt), name, MOVEMENT_TYPES[m.type]?.label ?? m.type, m.delta, m.balance, m.ref, m.note]),
      ),
    );
  }

  return new Response("Bad request", { status: 400 });
}
