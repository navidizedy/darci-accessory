import { and, count, desc, eq, gte, inArray, lt, ne, notInArray, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { categories, orderItems, orders, products, stockMovements, users } from "@/db/schema";
import { PAYMENT_FAILED_STATUSES } from "@/lib/format";
import { LOW_STOCK } from "@/lib/stock";
import { effPrice } from "@/lib/queries";
import { tehranAddDays, tehranDayFromIso, tehranIsoDay, tehranParts, tehranStartOfDay, tehranStartOfMonth } from "@/lib/tz";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const pad = (n: number) => String(n).padStart(2, "0");
/** «2026-03-21» روز میلادی به وقت تهران */
export const isoDay = (d: Date) => tehranIsoDay(d);
const monthKey = (d: Date) => {
  const p = tehranParts(d);
  return `${p.y}-${pad(p.m)}`;
};

export const PRESETS: { key: string; label: string; days: number }[] = [
  { key: "today", label: "امروز", days: 1 },
  { key: "7d", label: "۷ روز اخیر", days: 7 },
  { key: "30d", label: "۳۰ روز اخیر", days: 30 },
  { key: "90d", label: "۹۰ روز اخیر", days: 90 },
  { key: "365d", label: "یک سال اخیر", days: 365 },
];

export type Range = { from: Date; to: Date; key: string; fromStr: string; toStr: string; days: number; monthly: boolean };

function parseDay(v: string | undefined): Date | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const dt = tehranDayFromIso(v);
  if (!dt) return null;
  const y = tehranParts(dt).y;
  return y < 2000 || y > 2100 ? null : dt;
}

/** بازه‌ی زمانی گزارش از روی پارامترهای آدرس (range یا from/to). `to` انتهای بازه (غیرشامل) است. */
export function parseRange(sp: SP): Range {
  const today = tehranStartOfDay();
  const tomorrow = tehranAddDays(today, 1);

  let key = one(sp.range) ?? "30d";
  let from: Date;
  let to = tomorrow;
  const f = parseDay(one(sp.from));
  const t = parseDay(one(sp.to));
  if (f && t && t >= f) {
    key = "custom";
    from = f;
    to = tehranAddDays(t, 1);
    if (to.getTime() - from.getTime() > 1100 * 86400000) from = new Date(to.getTime() - 1100 * 86400000);
  } else {
    const p = PRESETS.find((x) => x.key === key) ?? PRESETS[2];
    key = p.key;
    from = tehranAddDays(today, -(p.days - 1));
  }
  const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / 86400000));
  const last = tehranAddDays(to, -1);
  return { from, to, key, fromStr: isoDay(from), toStr: isoDay(last), days, monthly: days > 92 };
}

export const rangeQuery = (r: Range) => (r.key === "custom" ? `from=${r.fromStr}&to=${r.toStr}` : `range=${r.key}`);

/** سفارش‌های «فروش واقعی»: پرداخت‌شده در بازه */
export const paidCond = (r: Range) =>
  and(eq(orders.paymentStatus, "paid"), gte(orders.createdAt, r.from), lt(orders.createdAt, r.to)) as SQL;
const inRange = (r: Range) => and(gte(orders.createdAt, r.from), lt(orders.createdAt, r.to)) as SQL;

/** ستون timestamp (ذخیره‌شده به UTC) ← ساعت دیواری تهران؛ برای گروه‌بندی روزانه/ماهانه */
export const tehranLocal = (col: Parameters<typeof sql>[1]) => sql`((${col} at time zone 'UTC') at time zone 'Asia/Tehran')`;

const num = (e: SQL) => e.mapWith(Number);
const sum = (c: Parameters<typeof sql>[1]) => num(sql<number>`coalesce(sum(${c}),0)`);

export async function salesSummary(r: Range) {
  const [[rev], [unpaid], [failedPay], [refunded], [cust], [items]] = await Promise.all([
    db
      .select({
        n: count(),
        total: sum(orders.total),
        subtotal: sum(orders.subtotal),
        discount: sum(orders.discount),
        club: sum(orders.clubDiscount),
        buyers: num(sql<number>`count(distinct ${orders.phone})`),
      })
      .from(orders)
      .where(paidCond(r)),
    db.select({ n: count(), total: sum(orders.total) }).from(orders).where(and(inRange(r), eq(orders.paymentStatus, "unpaid"))),
    // پرداخت ناموفق، انصراف مشتری از درگاه یا منقضی‌شده
    db.select({ n: count(), total: sum(orders.total) }).from(orders).where(and(inRange(r), inArray(orders.paymentStatus, [...PAYMENT_FAILED_STATUSES]))),
    db.select({ n: count(), total: sum(orders.total) }).from(orders).where(and(inRange(r), eq(orders.paymentStatus, "refunded"))),
    db.select({ n: count() }).from(users).where(and(eq(users.role, "customer"), gte(users.createdAt, r.from), lt(users.createdAt, r.to))),
    db
      .select({
        qty: sum(orderItems.quantity),
        revenue: sum(sql`${orderItems.price} * ${orderItems.quantity}`),
        costedRevenue: sum(sql`case when ${orderItems.costPrice} > 0 then ${orderItems.price} * ${orderItems.quantity} else 0 end`),
        profit: sum(sql`case when ${orderItems.costPrice} > 0 then (${orderItems.price} - ${orderItems.costPrice}) * ${orderItems.quantity} else 0 end`),
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(paidCond(r)),
  ]);
  return { rev, unpaid, failedPay, refunded, newCustomers: cust.n, items };
}

export async function salesSeries(r: Range) {
  const unit = r.monthly ? "month" : "day";
  const fmt = r.monthly ? "YYYY-MM" : "YYYY-MM-DD";
  const rows = await db
    .select({
      k: sql<string>`to_char(date_trunc(${unit}, ${tehranLocal(orders.createdAt)}), ${fmt})`,
      sum: sum(orders.total),
      n: count(),
    })
    .from(orders)
    .where(paidCond(r))
    .groupBy(sql`1`);
  const map = new Map(rows.map((x) => [x.k, x]));
  const out: { key: string; date: Date; sum: number; n: number }[] = [];
  let d = r.monthly ? tehranStartOfMonth(r.from) : r.from;
  while (d < r.to) {
    const key = r.monthly ? monthKey(d) : isoDay(d);
    out.push({ key, date: d, sum: map.get(key)?.sum ?? 0, n: map.get(key)?.n ?? 0 });
    d = r.monthly ? tehranStartOfMonth(d, 1) : tehranAddDays(d, 1);
  }
  return out;
}

export async function ordersByStatus(r: Range) {
  return db.select({ status: orders.status, n: count(), total: sum(orders.total) }).from(orders).where(inRange(r)).groupBy(orders.status);
}

export async function ordersByPayment(r: Range) {
  return db.select({ status: orders.paymentStatus, n: count(), total: sum(orders.total) }).from(orders).where(inRange(r)).groupBy(orders.paymentStatus);
}

export async function salesByProvince(r: Range, limit = 8) {
  return db
    .select({ province: sql<string>`coalesce(nullif(${orders.province}, ''), 'نامشخص')`, n: count(), total: sum(orders.total) })
    .from(orders)
    .where(paidCond(r))
    .groupBy(sql`1`)
    .orderBy(desc(sum(orders.total)))
    .limit(limit);
}

export async function couponUsage(r: Range) {
  return db
    .select({ code: orders.couponCode, n: count(), discount: sum(sql`${orders.discount} - ${orders.clubDiscount}`), total: sum(orders.total) })
    .from(orders)
    .where(and(paidCond(r), ne(orders.couponCode, "")))
    .groupBy(orders.couponCode)
    .orderBy(desc(count()))
    .limit(10);
}

export async function topProducts(r: Range, limit = 10) {
  const qty = sum(orderItems.quantity);
  return db
    .select({
      productId: orderItems.productId,
      name: sql<string>`max(${orderItems.name})`,
      qty,
      revenue: sum(sql`${orderItems.price} * ${orderItems.quantity}`),
      profit: sum(sql`case when ${orderItems.costPrice} > 0 then (${orderItems.price} - ${orderItems.costPrice}) * ${orderItems.quantity} else 0 end`),
      orders: num(sql<number>`count(distinct ${orderItems.orderId})`),
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(paidCond(r))
    .groupBy(orderItems.productId, orderItems.name)
    .orderBy(desc(qty))
    .limit(limit);
}

export async function salesByCategory(r: Range) {
  const revenue = sum(sql`${orderItems.price} * ${orderItems.quantity}`);
  return db
    .select({ name: sql<string>`coalesce(${categories.name}, 'بدون دسته')`, qty: sum(orderItems.quantity), revenue })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .leftJoin(products, eq(products.id, orderItems.productId))
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(paidCond(r))
    .groupBy(sql`1`)
    .orderBy(desc(revenue));
}

/** محصولات موجودی‌دار بدون هیچ فروش در بازه */
export async function unsoldProducts(r: Range, limit = 10) {
  const sold = await db
    .selectDistinct({ id: orderItems.productId })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(paidCond(r));
  const ids = sold.map((s) => s.id).filter((x): x is number => x !== null);
  return db
    .select({ id: products.id, name: products.name, stock: products.stock, price: products.price, image: products.images })
    .from(products)
    .where(and(eq(products.isActive, true), sql`${products.stock} > 0`, ids.length ? notInArray(products.id, ids) : undefined))
    .orderBy(desc(products.stock))
    .limit(limit);
}

export async function mostViewed(limit = 8) {
  return db
    .select({ id: products.id, name: products.name, views: products.viewCount, sold: products.soldCount })
    .from(products)
    .orderBy(desc(products.viewCount))
    .limit(limit);
}

export async function topCustomers(r: Range, limit = 10) {
  const total = sum(orders.total);
  return db
    .select({ phone: orders.phone, name: sql<string>`max(${orders.customerName})`, n: count(), total, last: sql<Date>`max(${orders.createdAt})` })
    .from(orders)
    .where(paidCond(r))
    .groupBy(orders.phone)
    .orderBy(desc(total))
    .limit(limit);
}

export async function customerStats(r: Range) {
  const t = db.select({ phone: orders.phone, n: count().as("n") }).from(orders).where(paidCond(r)).groupBy(orders.phone).as("t");
  const [rep] = await db.select({ buyers: count(), repeat: num(sql<number>`count(*) filter (where ${t.n} > 1)`) }).from(t);
  const [[all], [blocked], [noOrder]] = await Promise.all([
    db.select({ n: count() }).from(users).where(eq(users.role, "customer")),
    db.select({ n: count() }).from(users).where(and(eq(users.role, "customer"), eq(users.isBlocked, true))),
    db.select({ n: count() }).from(users).where(and(eq(users.role, "customer"), sql`not exists (select 1 from ${orders} where ${orders.userId} = ${users.id})`)),
  ]);
  return { buyers: rep.buyers, repeat: rep.repeat, all: all.n, blocked: blocked.n, noOrder: noOrder.n };
}

export async function signupsSeries(r: Range) {
  const unit = r.monthly ? "month" : "day";
  const fmt = r.monthly ? "YYYY-MM" : "YYYY-MM-DD";
  const rows = await db
    .select({ k: sql<string>`to_char(date_trunc(${unit}, ${tehranLocal(users.createdAt)}), ${fmt})`, n: count() })
    .from(users)
    .where(and(eq(users.role, "customer"), gte(users.createdAt, r.from), lt(users.createdAt, r.to)))
    .groupBy(sql`1`);
  const map = new Map(rows.map((x) => [x.k, x.n]));
  const out: { key: string; date: Date; n: number }[] = [];
  let d = r.monthly ? tehranStartOfMonth(r.from) : r.from;
  while (d < r.to) {
    const key = r.monthly ? monthKey(d) : isoDay(d);
    out.push({ key, date: d, n: map.get(key) ?? 0 });
    d = r.monthly ? tehranStartOfMonth(d, 1) : tehranAddDays(d, 1);
  }
  return out;
}

/* ---------------- انبار ---------------- */


export async function stockStats() {
  const [s] = await db
    .select({
      products: count(),
      units: sum(products.stock),
      saleValue: sum(sql`${products.stock} * ${effPrice}`),
      costValue: sum(sql`${products.stock} * ${products.costPrice}`),
      costedUnits: sum(sql`case when ${products.costPrice} > 0 then ${products.stock} else 0 end`),
      out: num(sql<number>`count(*) filter (where ${products.stock} <= 0)`),
      low: num(sql<number>`count(*) filter (where ${products.stock} > 0 and ${products.stock} <= ${LOW_STOCK})`),
      hidden: num(sql<number>`count(*) filter (where ${products.isActive} = false and ${products.stock} > 0)`),
    })
    .from(products);
  return s;
}

export async function stockByCategory() {
  const value = sum(sql`${products.stock} * ${effPrice}`);
  return db
    .select({ name: sql<string>`coalesce(${categories.name}, 'بدون دسته')`, products: count(), units: sum(products.stock), value })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .groupBy(sql`1`)
    .orderBy(desc(value));
}

/** محصولات با موجودی ولی بدون هیچ فروش پرداخت‌شده در بازه (کالای راکد) */
export async function deadStock(r: Range, limit = 10) {
  const sold = await db
    .selectDistinct({ id: orderItems.productId })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(paidCond(r));
  const ids = sold.map((s) => s.id).filter((x): x is number => x !== null);
  return db
    .select({ id: products.id, name: products.name, stock: products.stock, value: sql<number>`${products.stock} * ${effPrice}`.mapWith(Number) })
    .from(products)
    .where(and(sql`${products.stock} > 0`, ids.length ? notInArray(products.id, ids) : undefined))
    .orderBy(desc(sql`${products.stock} * ${effPrice}`))
    .limit(limit);
}

/** محصولاتی که موجودی‌شان تمام شده یا رو به اتمام است (نیازمند شارژ) */
export async function lowStockProducts(limit = 10) {
  return db
    .select({ id: products.id, name: products.name, stock: products.stock, sold: products.soldCount })
    .from(products)
    .where(sql`${products.stock} <= ${LOW_STOCK}`)
    .orderBy(products.stock, desc(products.soldCount))
    .limit(limit);
}

const inMoveRange = (r: Range) => and(gte(stockMovements.createdAt, r.from), lt(stockMovements.createdAt, r.to)) as SQL;

/** خلاصه‌ی گردش انبار در بازه: ورود، خروج، فروش، ضایعات و تعداد تغییرات (بر حسب عدد کالا) */
export async function movementSummary(r: Range) {
  const [row] = await db
    .select({
      changes: count(),
      inUnits: num(sql<number>`coalesce(sum(case when ${stockMovements.delta} > 0 then ${stockMovements.delta} else 0 end),0)`),
      outUnits: num(sql<number>`coalesce(sum(case when ${stockMovements.delta} < 0 then -${stockMovements.delta} else 0 end),0)`),
      soldUnits: num(sql<number>`coalesce(sum(case when ${stockMovements.type} = 'sale' then -${stockMovements.delta} else 0 end),0)`),
      damagedUnits: num(sql<number>`coalesce(sum(case when ${stockMovements.type} = 'damaged' then -${stockMovements.delta} else 0 end),0)`),
      receivedUnits: num(sql<number>`coalesce(sum(case when ${stockMovements.type} = 'receive' then ${stockMovements.delta} else 0 end),0)`),
    })
    .from(stockMovements)
    .where(inMoveRange(r));
  return row;
}

/** گردش انبار به تفکیک نوع تغییر در بازه */
export async function movementsByType(r: Range) {
  return db
    .select({ type: stockMovements.type, n: count(), net: num(sql<number>`coalesce(sum(${stockMovements.delta}),0)`) })
    .from(stockMovements)
    .where(inMoveRange(r))
    .groupBy(stockMovements.type)
    .orderBy(desc(count()));
}

/** ورود و خروج روزانه (یا ماهانه) انبار برای نمودار؛ مقادیر برحسب عدد کالا */
export async function movementSeries(r: Range) {
  const unit = r.monthly ? "month" : "day";
  const fmt = r.monthly ? "YYYY-MM" : "YYYY-MM-DD";
  const rows = await db
    .select({
      k: sql<string>`to_char(date_trunc(${unit}, ${tehranLocal(stockMovements.createdAt)}), ${fmt})`,
      inUnits: num(sql<number>`coalesce(sum(case when ${stockMovements.delta} > 0 then ${stockMovements.delta} else 0 end),0)`),
      outUnits: num(sql<number>`coalesce(sum(case when ${stockMovements.delta} < 0 then -${stockMovements.delta} else 0 end),0)`),
      n: count(),
    })
    .from(stockMovements)
    .where(inMoveRange(r))
    .groupBy(sql`1`);
  const map = new Map(rows.map((x) => [x.k, x]));
  const out: { key: string; date: Date; inUnits: number; outUnits: number; n: number }[] = [];
  let d = r.monthly ? tehranStartOfMonth(r.from) : r.from;
  while (d < r.to) {
    const key = r.monthly ? monthKey(d) : isoDay(d);
    const row = map.get(key);
    out.push({ key, date: d, inUnits: row?.inUnits ?? 0, outUnits: row?.outUnits ?? 0, n: row?.n ?? 0 });
    d = r.monthly ? tehranStartOfMonth(d, 1) : tehranAddDays(d, 1);
  }
  return out;
}

export { inArray };
