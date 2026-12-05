import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, products, type Order } from "@/db/schema";
import { applyStock, type Tx } from "@/lib/stock";
import { releaseCouponUsage } from "@/lib/orders";
import { sendOrderSms } from "@/lib/sms";

/**
 * چرخه‌ی پرداخت سفارش (کاملاً خودکار؛ مدیر وضعیت پرداخت را دستی تغییر نمی‌دهد):
 *
 *  ثبت سفارش  ──►  unpaid (کالا برای مشتری رزرو می‌شود)
 *     │
 *     ├─ بازگشت موفق از درگاه ► settlePayment(code, {kind:"paid", ref})  ► paid + سفارش «در حال پردازش»
 *     ├─ خطا / انصراف مشتری    ► settlePayment(code, {kind:"failed" | "user_cancelled"}) ► مشتری می‌تواند دوباره پرداخت کند
 *     └─ گذشت PAYMENT_EXPIRE_MINUTES بدون پرداخت ► expireUnpaidOrders() ► expired + موجودی رزروشده آزاد می‌شود
 *
 * برای اتصال درگاه (زرین‌پال یا اقساطی) فقط باید initiatePayment را کامل کنید و در مسیر بازگشت از درگاه
 * (مثلاً app/api/payment/callback/route.ts) پس از Verify، settlePayment را صدا بزنید. راهنما در docs/DEPLOY.md.
 */

/** نام درگاه فعال (PAYMENT_GATEWAY در .env)؛ خالی = درگاه هنوز متصل نیست */
export function gatewayName(): string {
  return (process.env.PAYMENT_GATEWAY ?? "").trim().toLowerCase();
}
export function gatewayEnabled(): boolean {
  return gatewayName() !== "";
}

/** مهلت پرداخت از زمان ثبت سفارش (دقیقه) */
export function paymentWindowMinutes(): number {
  const n = Number(process.env.PAYMENT_EXPIRE_MINUTES);
  return Number.isFinite(n) && n >= 10 ? Math.floor(n) : 60;
}

/** وضعیت‌هایی که هنوز اجازه‌ی پرداخت (یا پرداخت مجدد) دارند */
export const PAYABLE_STATUSES = ["unpaid", "failed", "user_cancelled"] as const;

export function isPayable(o: Pick<Order, "status" | "paymentStatus" | "createdAt">): boolean {
  if (o.status !== "pending") return false;
  if (!(PAYABLE_STATUSES as readonly string[]).includes(o.paymentStatus)) return false;
  return Date.now() - o.createdAt.getTime() < paymentWindowMinutes() * 60_000;
}

export type InitiateResult = { ok: true; url: string } | { ok: false; message: string };

/**
 * شروع پرداخت: تراکنش را در درگاه می‌سازد و آدرس انتقال مشتری به درگاه را برمی‌گرداند.
 * ⚠️ این تابع نقطه‌ی اتصال درگاه است. نمونه‌ی زرین‌پال در docs/DEPLOY.md آمده است.
 */
export async function initiatePayment(order: Pick<Order, "id" | "code" | "total" | "phone">): Promise<InitiateResult> {
  void order;
  switch (gatewayName()) {
    // case "zarinpal": return startZarinpal(order);
    default:
      return { ok: false, message: "درگاه پرداخت هنوز متصل نشده است." };
  }
}

/** آیا موجودی این سفارش هنوز برای مشتری رزرو است؟ (پس از انقضا یا پرداخت، دیگر رزرو نیست/نباید آزاد شود) */
export const isStockReserved = (o: Pick<Order, "paymentStatus">) => (PAYABLE_STATUSES as readonly string[]).includes(o.paymentStatus);

/** آزادسازی موجودی رزروشده‌ی سفارش و کد تخفیف آن. سفارش باید قبلاً با قفل (for update) خوانده شده باشد. */
export async function releaseOrderTx(tx: Tx, o: Order, note: string, userId?: number | null) {
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, o.id));
  for (const it of items) {
    if (!it.productId) continue;
    await applyStock(tx, { productId: it.productId, delta: it.quantity, type: "release", ref: o.code, note, userId });
    await tx.update(products).set({ soldCount: sql`greatest(${products.soldCount} - ${it.quantity}, 0)` }).where(eq(products.id, it.productId));
  }
  if (o.couponCode) await releaseCouponUsage(tx, o.id);
}

export type PaymentOutcome = { kind: "paid"; ref: string } | { kind: "failed" } | { kind: "user_cancelled" };

/**
 * ثبت نتیجه‌ی پرداخت (idempotent؛ صدا زدن چندباره‌ی آن مشکلی ایجاد نمی‌کند).
 * فقط همین تابع (و منقضی‌سازی خودکار) وضعیت پرداخت را تغییر می‌دهد.
 */
export async function settlePayment(code: string, outcome: PaymentOutcome): Promise<Order | null> {
  let justPaid = false;
  const result = await db.transaction(async (tx) => {
    const [o] = await tx.select().from(orders).where(eq(orders.code, code)).for("update");
    if (!o) return null;

    if (outcome.kind === "paid") {
      if (o.paymentStatus === "paid" || o.paymentStatus === "refunded") return o;
      // پرداختِ دیرهنگام (پس از انقضا): موجودی دوباره برای این سفارش کسر می‌شود
      if (o.paymentStatus === "expired") {
        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, o.id));
        for (const it of items) {
          if (!it.productId) continue;
          await applyStock(tx, { productId: it.productId, delta: -it.quantity, type: "sale", ref: o.code, note: "پرداخت پس از پایان مهلت" });
          await tx.update(products).set({ soldCount: sql`${products.soldCount} + ${it.quantity}` }).where(eq(products.id, it.productId));
        }
      }
      const [u] = await tx
        .update(orders)
        .set({
          paymentStatus: "paid",
          paymentRef: outcome.ref.slice(0, 100),
          paidAt: new Date(),
          status: o.status === "pending" ? "processing" : o.status,
        })
        .where(eq(orders.id, o.id))
        .returning();
      justPaid = true;
      return u;
    }

    // خطا یا انصراف: فقط از وضعیت‌های پرداخت‌نشده
    if (o.status !== "pending" || !(PAYABLE_STATUSES as readonly string[]).includes(o.paymentStatus)) return o;
    const [u] = await tx.update(orders).set({ paymentStatus: outcome.kind }).where(eq(orders.id, o.id)).returning();
    return u;
  });
  // پیامک «سفارش شما ثبت شد» فقط یک بار و پس از تأیید پرداخت از درگاه (خارج از تراکنش؛ خطای پیامک روی سفارش اثری ندارد)
  if (justPaid && result) void notifyOrderPaid(result);
  return result;
}

async function notifyOrderPaid(o: Order) {
  try {
    const [r] = await db.select({ n: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`.mapWith(Number) }).from(orderItems).where(eq(orderItems.orderId, o.id));
    await sendOrderSms({ phone: o.phone, customerName: o.customerName, code: o.code, total: o.total, itemsCount: r?.n ?? 0, trackingCode: o.trackingCode });
  } catch (e) {
    console.error("[sms] order notify failed:", e instanceof Error ? e.message : e);
  }
}

/** شروع دوباره‌ی پرداخت برای سفارشی که قبلاً ناموفق بوده؛ وضعیت به «در انتظار پرداخت» برمی‌گردد */
export async function reopenPayment(orderId: number) {
  await db
    .update(orders)
    .set({ paymentStatus: "unpaid" })
    .where(and(eq(orders.id, orderId), eq(orders.status, "pending"), inArray(orders.paymentStatus, ["failed", "user_cancelled"])));
}

/**
 * سفارش‌های پرداخت‌نشده‌ای که مهلتشان گذشته منقضی می‌شوند و موجودی کالای رزروشده‌ی آن‌ها آزاد می‌شود.
 * هر ۵ دقیقه از bootstrap صدا زده می‌شود (فقط وقتی PAYMENT_GATEWAY تنظیم شده باشد).
 */
export async function expireUnpaidOrders(limit = 100): Promise<number> {
  const cutoff = new Date(Date.now() - paymentWindowMinutes() * 60_000);
  const stale = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "pending"), inArray(orders.paymentStatus, [...PAYABLE_STATUSES]), lt(orders.createdAt, cutoff)))
    .limit(limit);
  let n = 0;
  for (const { id } of stale) {
    await db.transaction(async (tx) => {
      const [o] = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
      // دوباره بررسی می‌شود؛ شاید هم‌زمان پرداخت شده باشد
      if (!o || o.status !== "pending" || !(PAYABLE_STATUSES as readonly string[]).includes(o.paymentStatus)) return;
      await releaseOrderTx(tx, o, "انقضای مهلت پرداخت");
      await tx.update(orders).set({ paymentStatus: "expired" }).where(eq(orders.id, o.id));
      n++;
    });
  }
  return n;
}
