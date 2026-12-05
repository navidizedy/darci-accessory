import type { Order, OrderItem } from "@/db/schema";
import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PAYMENT_TONES,
  formatDateTime,
  formatPrice,
  toFa,
} from "@/lib/format";
import { shippingLabel, shippingNote } from "@/lib/shipping";
import { StatusBadge } from "./StatusBadge";

const STEPS = ["pending", "processing", "shipped", "delivered"] as const;

export function OrderDetail({ order, items }: { order: Order; items: OrderItem[] }) {
  const idx = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-ash">کد سفارش</p>
          <p className="font-display text-2xl tracking-widest">{order.code}</p>
        </div>
        <div className="text-end">
          <StatusBadge status={order.status} />
          <p className="mt-2 text-xs text-ash">{formatDateTime(order.createdAt)}</p>
        </div>
      </div>

      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="text-center">
            <div className="relative mb-3 h-px bg-bone">
              <div className={`absolute inset-y-0 end-0 h-[2px] -translate-y-px bg-ink transition-all duration-1000 ease-lux ${i <= idx ? "w-full" : "w-0"}`} />
            </div>
            <span className={`text-[0.7rem] sm:text-xs ${i <= idx ? "text-ink" : "text-mist"}`}>
              {ORDER_STATUSES[s].label}
            </span>
          </li>
        ))}
      </ol>

      <ul className="divide-y divide-bone border-y border-bone">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-4 py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {i.image && <img src={i.image} alt="" className="h-16 w-14 bg-linen object-cover" />}
            <div className="flex-1 text-sm">
              {i.name}
              {(i.design || i.color || i.size) && (
                <span className="block text-xs text-ash">
                  {[i.design && `طرح: ${i.design}`, i.color && `رنگ: ${i.color}`, i.size && `سایز: ${i.size}`].filter(Boolean).join(" · ")}
                </span>
              )}
              <span className="block text-xs text-ash">{toFa(i.quantity)} × {formatPrice(i.price)}</span>
            </div>
            <span className="text-sm tabular-nums">{formatPrice(i.price * i.quantity)}</span>
          </li>
        ))}
      </ul>

      <div className="grid gap-8 text-sm md:grid-cols-2">
        <div className="space-y-2 leading-7">
          <p className="text-xs text-ash">گیرنده</p>
          <p>{order.customerName} — <span dir="ltr">{toFa(order.phone)}</span></p>
          <p className="text-ash">{order.province}، {order.city}، {order.address}</p>
          {order.postalCode && <p className="text-ash">کد پستی: {toFa(order.postalCode)}</p>}
          <p className="text-xs text-ash">شیوه ارسال</p>
          <p>{shippingLabel(order.shippingMethod)}</p>
          {order.trackingCode && <p>کد رهگیری پستی: <b className="font-medium">{toFa(order.trackingCode)}</b></p>}
        </div>
        <dl className="space-y-2">
          <div className="flex justify-between"><dt className="text-ash">جمع کالاها</dt><dd className="tabular-nums">{formatPrice(order.subtotal)}</dd></div>
          {order.discount > 0 && <div className="flex justify-between"><dt className="text-ash">تخفیف {order.couponCode && `(${order.couponCode})`}{order.clubDiscount > 0 && ` (شامل ${formatPrice(order.clubDiscount)} تخفیف کلاب مشتریان)`}</dt><dd className="tabular-nums">- {formatPrice(order.discount)}</dd></div>}
          <div className="flex justify-between"><dt className="text-ash">هزینه ارسال</dt><dd className="tabular-nums">{order.shippingCost > 0 ? `${formatPrice(order.shippingCost)} تومان` : order.shippingMethod === "courier" ? "کرایه‌ی پیک هنگام تحویل" : "پس‌کرایه"}</dd></div>
          <div className="flex justify-between border-t border-bone pt-3 font-medium"><dt>مبلغ قابل پرداخت</dt><dd className="tabular-nums">{formatPrice(order.total)} تومان</dd></div>
          <div className="flex justify-between text-xs text-ash"><dt>{PAYMENT_METHODS[order.paymentMethod] ?? order.paymentMethod}</dt><dd className={PAYMENT_TONES[order.paymentStatus] ?? ""}>{PAYMENT_STATUSES[order.paymentStatus] ?? order.paymentStatus}</dd></div>
          {order.paidAt && <div className="flex justify-between text-xs text-ash"><dt>زمان پرداخت</dt><dd>{formatDateTime(order.paidAt)}</dd></div>}
          <p className="pt-1 text-xs leading-6 text-mist">{shippingNote(order.shippingMethod, order.shippingCost)}</p>
        </dl>
      </div>
    </div>
  );
}
