"use server";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { getSessionUser, rateLimit } from "@/lib/auth";
import { gatewayEnabled, initiatePayment, isPayable, reopenPayment } from "@/lib/payment";
import { cleanLine } from "@/lib/validation";

export type RetryResult = { ok: true; url: string } | { ok: false; message: string };

/** پرداخت (یا پرداخت مجدد) سفارشی که هنوز پرداخت نشده؛ فقط صاحب سفارش و فقط تا پایان مهلت پرداخت */
export async function payOrder(codeRaw: string): Promise<RetryResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "ابتدا وارد حساب کاربری خود شوید." };
  if (!(await rateLimit(`pay:${user.id}`, 20, 10 * 60 * 1000))) return { ok: false, message: "تعداد تلاش‌ها زیاد بود. چند دقیقه بعد دوباره امتحان کنید." };
  const code = cleanLine(codeRaw, 20).toUpperCase();
  const [o] = await db.select().from(orders).where(and(eq(orders.code, code), eq(orders.userId, user.id))).limit(1);
  if (!o) return { ok: false, message: "سفارش پیدا نشد." };
  if (o.paymentStatus === "paid") return { ok: false, message: "این سفارش قبلاً پرداخت شده است." };
  if (!isPayable(o)) return { ok: false, message: "مهلت پرداخت این سفارش تمام شده است. لطفاً سفارش جدید ثبت کنید." };
  if (!gatewayEnabled()) return { ok: false, message: "درگاه پرداخت هنوز فعال نشده است. همکاران ما با شما تماس می‌گیرند." };
  await reopenPayment(o.id);
  const r = await initiatePayment(o);
  return r.ok ? { ok: true, url: r.url } : { ok: false, message: r.message };
}
