import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ORDER_STATUSES, PAYMENT_STATUSES, formatDateTime, formatNumber, toFa } from "@/lib/format";
import { shippingLabel, shippingNote } from "@/lib/shipping";
import { cleanLine } from "@/lib/validation";
import { gatewayEnabled, isPayable } from "@/lib/payment";
import { PayButton } from "@/components/PayButton";

export const metadata: Metadata = { title: "جزئیات سفارش" };
const PILL: Record<string, string> = { amber: "amber", blue: "blue", violet: "blue", green: "green", red: "red" };

export default async function OrderPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const user = await requireUser("/panel/orders");
  const code = cleanLine(raw, 20).toUpperCase();
  const [o] = await db.select().from(orders).where(and(eq(orders.code, code), eq(orders.userId, user.id))).limit(1);
  if (!o) notFound();
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, o.id));
  const s = ORDER_STATUSES[o.status as keyof typeof ORDER_STATUSES];
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="v-box">
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <div><small style={{ color: "var(--c-muted)" }}>کد سفارش</small><h2 dir="ltr" style={{ margin: 0 }}>{o.code}</h2></div>
          <div><span className={`v-pill ${PILL[s?.tone ?? "amber"]}`}>{s?.label ?? o.status}</span><br /><small style={{ color: "var(--c-muted)" }}>{formatDateTime(o.createdAt)}</small></div>
        </div>
        {o.trackingCode && <p>کد رهگیری پستی: <b dir="ltr">{o.trackingCode}</b></p>}
        <p style={{ margin: 0 }}>وضعیت پرداخت: <b>{PAYMENT_STATUSES[o.paymentStatus] ?? o.paymentStatus}</b></p>
        {gatewayEnabled() && isPayable(o) && <div style={{ marginTop: 12 }}><PayButton code={o.code} retry={o.paymentStatus !== "unpaid"} /></div>}
      </div>
      <div className="v-box">
        <h2>اقلام سفارش</h2>
        {items.map((i) => (
          <div key={i.id} className="v-ci">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {i.image && <img src={i.image} alt="" style={{ width: 64, height: 64 }} />}
            <div className="nm">{i.name}{i.design && <small>طرح: {i.design}</small>}{i.color && <small>رنگ: {i.color}</small>}{i.size && <small>سایز: {i.size}</small>}<small>{toFa(i.quantity)} × {toFa(formatNumber(i.price))} تومان</small></div>
            <b>{toFa(formatNumber(i.price * i.quantity))}</b>
          </div>
        ))}
        <div className="v-sum"><span>جمع کالاها</span><span>{toFa(formatNumber(o.subtotal))}</span></div>
        {o.discount > 0 && <div className="v-sum"><span>تخفیف {o.couponCode && `(${o.couponCode})`}</span><span>−{toFa(formatNumber(o.discount))}</span></div>}
        <div className="v-sum"><span>هزینه ارسال ({shippingLabel(o.shippingMethod)})</span><span>{o.shippingCost > 0 ? toFa(formatNumber(o.shippingCost)) : o.shippingMethod === "courier" ? "هنگام تحویل" : "پس‌کرایه"}</span></div>
        <div className="v-sum t"><span>مبلغ کل (تومان)</span><span>{toFa(formatNumber(o.total))}</span></div>
      </div>
      <div className="v-box"><h2>نشانی تحویل</h2><p style={{ margin: 0 }}>{o.customerName} · <span dir="ltr">{o.phone}</span><br />{o.province}، {o.city}، {o.address}<br />کد پستی: {o.postalCode || "—"}</p><p style={{ margin: "8px 0 0", color: "var(--c-muted)", fontSize: 13 }}>{shippingNote(o.shippingMethod, o.shippingCost)}</p></div>
      {o.status === "delivered" && <div className="v-box"><Link href="/panel/tickets" className="v-btn ghost sm">ثبت درخواست مرجوعی یا تعویض (تیکت)</Link></div>}
      <Link href="/panel/orders" className="v-btn ghost sm" style={{ justifySelf: "start" }}>بازگشت به سفارش‌ها</Link>
    </div>
  );
}
