import Link from "next/link";
import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatDateTime, formatNumber, toFa } from "@/lib/format";
import { gatewayEnabled, isPayable } from "@/lib/payment";
import { cleanLine } from "@/lib/validation";
import { PayButton } from "@/components/PayButton";

export const metadata: Metadata = { title: "نتیجه‌ی پرداخت و سفارش", robots: { index: false } };

type View = { icon: string; color: string; title: string; text: string; pay?: "pay" | "retry" };

/** صفحه‌ی بازگشت از درگاه (و بعد از ثبت سفارش): نتیجه‌ی پرداخت بر اساس وضعیت واقعی سفارش در دیتابیس نمایش داده می‌شود */
export default async function OrderResultPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code: raw } = await searchParams;
  const code = cleanLine(raw, 20).toUpperCase();
  const user = await requireUser(`/order/result?code=${encodeURIComponent(code)}`);
  const [order] = /^[A-Z0-9]{4,20}$/.test(code)
    ? await db.select().from(orders).where(and(eq(orders.code, code), eq(orders.userId, user.id))).limit(1)
    : [];

  if (!order) {
    return (
      <div className="v-wrap" style={{ maxWidth: 520, textAlign: "center", padding: "50px 0" }}>
        <div className="v-box">
          <div style={{ fontSize: 46 }}>؟</div>
          <h1 style={{ fontSize: 22 }}>سفارش پیدا نشد</h1>
          <p>کد سفارش نامعتبر است یا این سفارش متعلق به حساب شما نیست.</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 16, flexWrap: "wrap" }}>
            <Link href="/panel/orders" className="v-btn">سفارش‌های من</Link>
            <Link href="/shop" className="v-btn ghost">ادامه خرید</Link>
          </div>
        </div>
      </div>
    );
  }

  const payable = isPayable(order);
  let v: View;
  if (order.paymentStatus === "refunded") {
    v = { icon: "!", color: "var(--c-red)", title: "مبلغ سفارش بازگردانده شد", text: "مبلغ این سفارش به شما بازگردانده شده است. برای پیگیری می‌توانید تیکت ثبت کنید." };
  } else if (order.paymentStatus === "paid") {
    v = { icon: "✓", color: "var(--c-green)", title: "پرداخت با موفقیت انجام شد", text: "سفارش شما ثبت و پرداخت آن تأیید شد. پس از آماده‌سازی، کد رهگیری مرسوله برای شما ثبت می‌شود." };
  } else if (order.paymentStatus === "expired") {
    v = { icon: "✕", color: "var(--c-red)", title: "مهلت پرداخت به پایان رسید", text: "پرداخت این سفارش انجام نشد. در صورت تمایل سفارش جدید ثبت کنید." };
  } else if (order.paymentStatus === "user_cancelled") {
    v = payable
      ? { icon: "✕", color: "var(--c-red)", title: "پرداخت انجام نشد", text: "شما از پرداخت انصراف دادید. سفارش شما هنوز نگه داشته شده و می‌توانید تا پایان مهلت دوباره پرداخت کنید.", pay: "retry" }
      : { icon: "✕", color: "var(--c-red)", title: "پرداخت انجام نشد", text: "مهلت پرداخت به پایان رسیده است." };
  } else if (order.paymentStatus === "failed") {
    v = payable
      ? { icon: "✕", color: "var(--c-red)", title: "پرداخت ناموفق بود", text: "تراکنش به نتیجه نرسید. اگر مبلغی از حساب شما کسر شده باشد، تا ۷۲ ساعت به حساب شما بازمی‌گردد. می‌توانید دوباره پرداخت کنید.", pay: "retry" }
      : { icon: "✕", color: "var(--c-red)", title: "پرداخت ناموفق بود", text: "مهلت پرداخت به پایان رسیده است." };
  } else if (gatewayEnabled() && payable) {
    v = { icon: "⏳", color: "var(--c-amber, #b7791f)", title: "در انتظار پرداخت", text: "سفارش شما ثبت شد و پس از پرداخت نهایی می‌شود.", pay: "pay" };
  } else {
    v = { icon: "✓", color: "var(--c-green)", title: "سفارش شما ثبت شد", text: "پرداخت آنلاین هنوز فعال نشده است؛ همکاران ما برای هماهنگی پرداخت با شما تماس می‌گیرند." };
  }

  return (
    <div className="v-wrap" style={{ maxWidth: 520, textAlign: "center", padding: "50px 0" }}>
      <div className="v-box">
        <div style={{ fontSize: 46, color: v.color }}>{v.icon}</div>
        <h1 style={{ fontSize: 22 }}>{v.title}</h1>
        <p style={{ color: "var(--c-muted)", fontSize: 14 }}>{v.text}</p>
        <p style={{ marginBottom: 4 }}>کد پیگیری سفارش</p>
        <p style={{ fontSize: 26, fontWeight: 900, letterSpacing: 3, margin: "0 0 10px" }} dir="ltr">{order.code}</p>
        <p>مبلغ سفارش: <b>{toFa(formatNumber(order.total))} تومان</b></p>
        {order.paymentStatus === "paid" && order.paidAt && (
          <p style={{ color: "var(--c-muted)", fontSize: 13.5 }}>
            زمان پرداخت: {formatDateTime(order.paidAt)}
            {order.paymentRef && <><br />شماره‌ی تراکنش: <bdi dir="ltr">{order.paymentRef}</bdi></>}
          </p>
        )}
        {v.pay && <div style={{ margin: "14px 0" }}><PayButton code={order.code} retry={v.pay === "retry"} /></div>}
        <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 16, flexWrap: "wrap" }}>
          <Link href={`/panel/orders/${order.code}`} className="v-btn ghost">جزئیات سفارش</Link>
          <Link href="/panel/orders" className="v-btn ghost">سفارش‌های من</Link>
          <Link href="/shop" className="v-btn ghost">ادامه خرید</Link>
        </div>
      </div>
    </div>
  );
}
