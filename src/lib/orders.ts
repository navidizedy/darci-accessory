import { and, count, eq, inArray, notInArray, sql } from "drizzle-orm";
import { couponUsages, coupons, orderItems, orders, products, type Coupon } from "@/db/schema";
import { normalizeFa, formatPrice, PAYMENT_FAILED_STATUSES } from "@/lib/format";
import { pricingFor } from "@/lib/variants";
import type { Tx } from "@/lib/stock";

/** یک ردیف سبد خرید برای محاسبه‌ی کد تخفیف: unit قیمت فعلی، regular قیمت بدون تخفیف */
export type CouponLine = { productId: number; unit: number; regular: number; qty: number };

export type CouponResult =
  | { ok: true; coupon: Coupon; discount: number; eligibleSubtotal: number; skipped: number }
  | { ok: false; message: string };

type Ex = Pick<Tx, "select">;

/**
 * اعتبارسنجی و محاسبه‌ی کد تخفیف (همیشه سمت سرور):
 * فعال بودن، تاریخ شروع و انقضا، سقف کل استفاده، سقف استفاده‌ی هر کاربر، فقط اولین خرید،
 * عدم اعمال روی کالاهای دارای تخفیف، حداقل مبلغ کالاهای مشمول و سقف مبلغ تخفیف.
 */
export async function evaluateCoupon(
  ex: Ex,
  codeRaw: string,
  lines: CouponLine[],
  userId: number,
  opts: { lock?: boolean } = {},
): Promise<CouponResult> {
  const code = normalizeFa(codeRaw).toUpperCase();
  if (!code) return { ok: false, message: "کد تخفیف را وارد کنید." };
  const q = ex.select().from(coupons).where(eq(coupons.code, code)).limit(1);
  const [c] = await (opts.lock ? q.for("update") : q);
  if (!c || !c.isActive) return { ok: false, message: "کد تخفیف نامعتبر است." };
  const now = Date.now();
  if (c.startsAt && c.startsAt.getTime() > now) return { ok: false, message: "زمان استفاده از این کد هنوز شروع نشده است." };
  if (c.expiresAt && c.expiresAt.getTime() < now) return { ok: false, message: "مهلت استفاده از این کد به پایان رسیده است." };
  if (c.maxUses !== null && c.usedCount >= c.maxUses) return { ok: false, message: "ظرفیت استفاده از این کد تکمیل شده است." };

  const [{ used }] = await ex
    .select({ used: count() })
    .from(couponUsages)
    .where(and(eq(couponUsages.couponId, c.id), eq(couponUsages.userId, userId)));
  if (used >= c.perUserLimit)
    return {
      ok: false,
      message: c.perUserLimit === 1 ? "شما قبلاً از این کد تخفیف استفاده کرده‌اید." : "سقف استفاده‌ی شما از این کد تکمیل شده است.",
    };

  if (c.firstOrderOnly) {
    const [{ prev }] = await ex
      .select({ prev: count() })
      .from(orders)
      .where(and(eq(orders.userId, userId), notInArray(orders.paymentStatus, [...PAYMENT_FAILED_STATUSES])));
    if (prev > 0) return { ok: false, message: "این کد فقط برای اولین خرید شما قابل استفاده است." };
  }

  const eligible = c.excludeDiscounted ? lines.filter((l) => l.unit >= l.regular) : lines;
  const skipped = lines.length - eligible.length;
  const eligibleSubtotal = eligible.reduce((s, l) => s + l.unit * l.qty, 0);
  if (eligible.length === 0 || eligibleSubtotal <= 0)
    return { ok: false, message: "این کد روی کالاهای دارای تخفیف اعمال نمی‌شود و کالای مشمولی در سبد شما نیست." };
  if (eligibleSubtotal < c.minOrder)
    return {
      ok: false,
      message: `حداقل مبلغ کالاهای مشمول برای این کد ${formatPrice(c.minOrder)} تومان است${skipped ? " (کالاهای دارای تخفیف حساب نمی‌شوند)" : ""}.`,
    };

  let raw = c.type === "percent" ? Math.floor((eligibleSubtotal * c.value) / 100) : c.value;
  if (c.type === "percent" && c.maxDiscount) raw = Math.min(raw, c.maxDiscount);
  return { ok: true, coupon: c, discount: Math.min(raw, eligibleSubtotal), eligibleSubtotal, skipped };
}

/** ردیف‌های سبد خرید را با قیمت‌های واقعی دیتابیس برای محاسبه‌ی کد تخفیف می‌سازد */
export async function couponLinesFromCart(
  ex: Ex,
  items: { id: number; qty: number; design?: string; color?: string }[],
): Promise<CouponLine[]> {
  const ids = [...new Set(items.map((i) => i.id))];
  if (ids.length === 0) return [];
  const rows = await ex.select().from(products).where(inArray(products.id, ids));
  const map = new Map(rows.map((r) => [r.id, r]));
  const out: CouponLine[] = [];
  for (const it of items) {
    const p = map.get(it.id);
    if (!p) continue;
    const pr = pricingFor(p, p.designs.length ? it.design ?? "" : "", p.colors.length ? it.color ?? "" : "");
    out.push({ productId: p.id, unit: pr.eff, regular: pr.price, qty: it.qty });
  }
  return out;
}

export function genOrderCode() {
  return "DA" + Math.floor(100000 + Math.random() * 900000);
}

/** استفاده‌ی ثبت‌شده‌ی یک سفارش از کد تخفیف را آزاد می‌کند (مثلاً با انقضای مهلت پرداخت یا حذف سفارش توسط مدیر) */
export async function releaseCouponUsage(tx: Tx, orderId: number) {
  const rows = await tx.delete(couponUsages).where(eq(couponUsages.orderId, orderId)).returning();
  for (const r of rows)
    await tx.update(coupons).set({ usedCount: sql`greatest(${coupons.usedCount} - 1, 0)` }).where(eq(coupons.id, r.couponId));
}

/** آیا این کاربر این محصول را سفارش داده است؟ (سفارش‌های منقضی‌شده‌ی پرداخت‌نشده حساب نمی‌شوند) */
export async function hasOrderedProduct(ex: Ex, userId: number, productId: number): Promise<boolean> {
  const rows = await ex
    .select({ id: orders.id })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(eq(orders.userId, userId), eq(orderItems.productId, productId), sql`${orders.paymentStatus} <> 'expired'`))
    .limit(1);
  return rows.length > 0;
}
