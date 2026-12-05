"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { couponUsages, coupons, orderItems, orders, products, reviews, stockNotifications } from "@/db/schema";
import { clientIp, getSessionUser, rateLimit } from "@/lib/auth";
import { isOptionSoldOut, pricingFor } from "@/lib/variants";
import { isAvailable } from "@/lib/format";
import { couponLinesFromCart, evaluateCoupon, genOrderCode, hasOrderedProduct } from "@/lib/orders";
import { SHIPPING_METHODS, courierAvailable, isShippingId } from "@/lib/shipping";
import { applyStock } from "@/lib/stock";
import { refreshShop } from "@/lib/cache";
import { gatewayEnabled, initiatePayment } from "@/lib/payment";
import { clubDiscountOf, getUserClub } from "@/lib/club";
import {
  Check,
  cleanLine,
  cleanPhone,
  cleanText,
  digitsOnly,
  field,
  parseInteger,
  type ActionState,
} from "@/lib/validation";

export type { ActionState };

export async function submitReview(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const c = new Check();
  const productId = parseInteger(field(fd, "productId"));
  const rating = parseInteger(field(fd, "rating"));
  const name = c.keep("name", cleanLine(field(fd, "name"), 60));
  const comment = c.keep("comment", cleanText(field(fd, "comment"), 1000));

  if (!Number.isInteger(productId) || productId <= 0) return { ok: false, message: "محصول نامعتبر است." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) c.fail("rating", "امتیاز باید بین ۱ تا ۵ باشد.");
  c.personName("name", name, "نام", 2);
  if (!comment) c.fail("comment", "متن دیدگاه را وارد کنید.");
  else c.length("comment", comment, "دیدگاه", 10, 1000);
  if (!c.ok) return c.result();

  const [exists] = await db.select({ id: products.id }).from(products).where(eq(products.id, productId)).limit(1);
  if (!exists) return { ok: false, message: "این محصول دیگر در فروشگاه وجود ندارد." };

  const user = await getSessionUser();
  if (!user) return { ok: false, message: "برای ثبت دیدگاه ابتدا وارد حساب کاربری خود شوید." };
  // فقط کاربری که این محصول را سفارش داده می‌تواند دیدگاه ثبت کند
  if (!(await hasOrderedProduct(db, user.id, productId)))
    return { ok: false, message: "فقط کاربرانی که این محصول را سفارش داده‌اند می‌توانند دیدگاه ثبت کنند." };
  if (!(await rateLimit(`review:${user.id}`, 5, 60 * 60 * 1000)))
    return { ok: false, message: "تعداد دیدگاه‌های ارسالی بیش از حد مجاز است. بعداً دوباره تلاش کنید." };
  await db.insert(reviews).values({ productId, userId: user.id, name, rating, comment });
  return { ok: true, message: "دیدگاه شما ثبت شد و پس از تأیید مدیر نمایش داده می‌شود." };
}

/** «موجود شد خبرم کن»: ثبت شماره موبایل برای محصول ناموجود */
export async function requestRestockNotify(productId: number, phoneInput: string): Promise<{ ok: boolean; message: string }> {
  const pid = Number(productId);
  if (!Number.isInteger(pid) || pid <= 0) return { ok: false, message: "محصول نامعتبر است." };
  const phone = cleanPhone(phoneInput);
  const c = new Check();
  c.phone("phone", phone);
  if (!c.ok) return { ok: false, message: c.errors.phone ?? "شماره موبایل معتبر نیست." };
  if (!(await rateLimit(`notify:${phone}`, 10, 60 * 60 * 1000)))
    return { ok: false, message: "تعداد درخواست‌ها بیش از حد مجاز است. بعداً دوباره تلاش کنید." };
  const [prod] = await db.select().from(products).where(eq(products.id, pid)).limit(1);
  if (!prod) return { ok: false, message: "این محصول دیگر در فروشگاه وجود ندارد." };
  if (isAvailable(prod)) return { ok: false, message: "این محصول هم‌اکنون موجود است و می‌توانید آن را سفارش دهید." };
  // اگر برای همین شماره درخواستِ در انتظار وجود دارد، دوباره ثبت نمی‌شود
  const [pending] = await db
    .select({ id: stockNotifications.id })
    .from(stockNotifications)
    .where(and(eq(stockNotifications.productId, pid), eq(stockNotifications.phone, phone), isNull(stockNotifications.notifiedAt)))
    .limit(1);
  if (pending) return { ok: true, message: "این شماره قبلاً برای این محصول ثبت شده است. به‌محض موجود شدن به شما اطلاع می‌دهیم." };
  await db
    .insert(stockNotifications)
    .values({ productId: pid, phone })
    .onConflictDoUpdate({ target: [stockNotifications.productId, stockNotifications.phone], set: { notifiedAt: null, createdAt: new Date() } });
  return { ok: true, message: "ثبت شد. به‌محض موجود شدن محصول به شما اطلاع می‌دهیم." };
}

export async function checkCoupon(code: string, rawItems: { id: number; qty: number; design?: string; color?: string; size?: string }[]) {
  const user = await getSessionUser();
  if (!user) return { ok: false as const, message: "برای استفاده از کد تخفیف ابتدا وارد حساب کاربری خود شوید." };
  const clean = cleanLine(code, 30).toUpperCase().replace(/\s+/g, "");
  if (!clean) return { ok: false as const, message: "کد تخفیف را وارد کنید." };
  if (!/^[A-Z0-9_-]{3,30}$/.test(clean)) return { ok: false as const, message: "کد تخفیف نامعتبر است." };
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) return { ok: false as const, message: "سبد خرید خالی است." };
  const items = rawItems.map((i) => ({
    id: Number(i?.id),
    qty: Math.min(99, Math.max(1, Math.floor(Number(i?.qty)) || 1)),
    design: cleanLine(i?.design ?? "", 40),
    color: cleanLine(i?.color ?? "", 40),
  })).filter((i) => Number.isInteger(i.id) && i.id > 0);
  if (!(await rateLimit(`coupon:${user.id}`, 30, 10 * 60 * 1000))) return { ok: false as const, message: "تعداد تلاش‌ها زیاد بود. چند دقیقه بعد دوباره امتحان کنید." };
  const lines = await couponLinesFromCart(db, items);
  const r = await evaluateCoupon(db, clean, lines, user.id);
  return r.ok
    ? { ok: true as const, discount: r.discount, code: r.coupon.code, skipped: r.skipped }
    : { ok: false as const, message: r.message };
}

export type OrderPayload = {
  items: { id: number; qty: number; design?: string; color?: string; size?: string }[];
  name: string;
  phone: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  note: string;
  shipping: string;
  paymentMethod: string;
  coupon: string;
};

export type PlaceOrderResult =
  | { ok: true; code: string; payUrl?: string }
  | { ok: false; message: string; errors?: Record<string, string> };

/** خطاهای قابل نمایش به مشتری (موجودی، گزینه‌ی نامعتبر، کد تخفیف …)؛ سایر خطاها فقط لاگ می‌شوند */
class OrderError extends Error {}

export async function placeOrder(p: OrderPayload): Promise<PlaceOrderResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "برای ثبت سفارش ابتدا وارد حساب کاربری خود شوید." };

  const c = new Check();
  const name = cleanLine(p.name, 60);
  const phone = cleanPhone(p.phone);
  const province = cleanLine(p.province, 40);
  const city = cleanLine(p.city, 40);
  const address = cleanLine(p.address, 400);
  const postal = digitsOnly(p.postalCode).slice(0, 10);
  const note = cleanText(p.note, 300);
  c.personName("name", name);
  c.phone("phone", phone);
  c.province("province", province);
  c.city("city", city);
  c.address("address", address);
  c.postalCode("postalCode", digitsOnly(p.postalCode), false);
  if (note.length > 300) c.fail("note", "توضیحات نباید بیشتر از ۳۰۰ کاراکتر باشد.");
  if (!c.ok) return { ok: false, message: c.result().message, errors: c.errors };

  if (!Array.isArray(p.items) || p.items.length === 0) return { ok: false, message: "سبد خرید خالی است." };
  if (p.items.length > 50) return { ok: false, message: "تعداد اقلام سبد خرید بیش از حد مجاز است." };
  const cartItems: { id: number; qty: number; design: string; color: string; size: string }[] = [];
  for (const it of p.items) {
    const id = Number(it?.id);
    const qty = Math.floor(Number(it?.qty));
    if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(qty) || qty < 1 || qty > 99)
      return { ok: false, message: "اطلاعات سبد خرید نامعتبر است. صفحه را دوباره بارگذاری کنید." };
    cartItems.push({
      id, qty,
      design: cleanLine(it?.design ?? "", 40),
      color: cleanLine(it?.color ?? "", 40),
      size: cleanLine(it?.size ?? "", 40),
    });
  }
  // شیوه‌ی ارسال: پست پیشتاز (۱۴۰ هزار تومان)، تیپاکس (پس‌کرایه) یا پیک (فقط تهران و کرج، کرایه هنگام تحویل)
  if (!isShippingId(p.shipping)) return { ok: false, message: "شیوه‌ی ارسال را انتخاب کنید.", errors: { shipping: "شیوه‌ی ارسال را انتخاب کنید." } };
  const shipping = SHIPPING_METHODS[p.shipping];
  if (shipping.id === "courier" && !courierAvailable(province, city))
    return { ok: false, message: "ارسال با پیک فقط برای شهرهای تهران و کرج امکان‌پذیر است.", errors: { shipping: "ارسال با پیک فقط برای تهران و کرج است." } };
  if (!(await rateLimit(`order:${user.id}`, 10, 60 * 60 * 1000)) || !(await rateLimit(`order-ip:${await clientIp()}`, 30, 60 * 60 * 1000)))
    return { ok: false, message: "تعداد سفارش‌ها بیش از حد مجاز است. بعداً تلاش کنید." };

  // تنها روش پرداخت، درگاه بانکی است (اتصال درگاه بعداً انجام می‌شود)
  const paymentMethod = "gateway";

  try {
    const code = await db.transaction(async (tx) => {
      const ids = [...new Set(cartItems.map((i) => i.id))];
      const rows = await tx
        .select()
        .from(products)
        .where(inArray(products.id, ids))
        .for("update");
      const map = new Map(rows.map((r) => [r.id, r]));

      const lines: { prod: (typeof rows)[number]; qty: number; design: string; color: string; size: string; unit: number; regular: number }[] = [];
      for (const it of cartItems) {
        const prod = map.get(it.id);
        const qty = it.qty;
        if (!prod) throw new OrderError("یکی از محصولات سبد خرید دیگر در فروشگاه وجود ندارد.");
        if (!isAvailable(prod))
          throw new OrderError(`محصول «${prod.name}» ناموجود است. لطفاً آن را از سبد خرید حذف کنید.`);
        if (prod.stock < qty) throw new OrderError(`موجودی «${prod.name}» کافی نیست (موجودی: ${prod.stock}).`);
        if (prod.designs.length > 0 && !prod.designs.includes(it.design))
          throw new OrderError(`برای «${prod.name}» یک طرح معتبر انتخاب کنید.`);
        if (prod.colors.length > 0 && !prod.colors.some((x) => x.name === it.color))
          throw new OrderError(`برای «${prod.name}» یک رنگ معتبر انتخاب کنید.`);
        if (prod.sizes.length > 0 && !prod.sizes.includes(it.size))
          throw new OrderError(`برای «${prod.name}» یک سایز معتبر انتخاب کنید.`);
        // گزینه‌ی ناموجودشده توسط مدیر قابل سفارش نیست
        for (const [kind, label, val] of [["designs", "طرح", it.design], ["colors", "رنگ", it.color], ["sizes", "سایز", it.size]] as const)
          if (val && isOptionSoldOut(prod, kind, val)) throw new OrderError(`${label} «${val}» برای «${prod.name}» ناموجود است. لطفاً گزینه‌ی دیگری انتخاب کنید.`);
        // گزینه‌ای که محصول ندارد نادیده گرفته می‌شود
        const design = prod.designs.length > 0 ? it.design : "";
        const color = prod.colors.length > 0 ? it.color : "";
        const size = prod.sizes.length > 0 ? it.size : "";
        // قیمت همیشه از روی پایگاه داده و بر اساس طرح انتخابی محاسبه می‌شود
        const pr = pricingFor(prod, design, color);
        const unit = pr.eff;
        const ex = lines.find((l) => l.prod.id === prod.id && l.design === design && l.color === color && l.size === size);
        if (ex) ex.qty += qty;
        else lines.push({ prod, qty, design, color, size, unit, regular: pr.price });
      }
      const perProduct = new Map<number, number>();
      for (const l of lines) perProduct.set(l.prod.id, (perProduct.get(l.prod.id) ?? 0) + l.qty);
      for (const l of lines)
        if (l.prod.stock < (perProduct.get(l.prod.id) ?? 0)) throw new OrderError(`موجودی «${l.prod.name}» کافی نیست.`);

      const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
      let discount = 0;
      let couponCode = "";
      let couponId = 0;
      const couponInput = cleanLine(p.coupon, 30).toUpperCase().replace(/\s+/g, "");
      if (couponInput) {
        // ردیف کد قفل می‌شود تا دو سفارش هم‌زمان نتوانند سقف استفاده را دور بزنند
        const cr = await evaluateCoupon(
          tx,
          couponInput,
          lines.map((l) => ({ productId: l.prod.id, unit: l.unit, regular: l.regular, qty: l.qty })),
          user.id,
          { lock: true },
        );
        if (!cr.ok) throw new OrderError(cr.message);
        discount = cr.discount;
        couponCode = cr.coupon.code;
        couponId = cr.coupon.id;
        await tx.update(coupons).set({ usedCount: sql`${coupons.usedCount} + 1` }).where(eq(coupons.id, cr.coupon.id));
      }
      // تخفیف خودکار کلاب مشتریان بر اساس لیگ کاربر (پس از کسر کد تخفیف)
      const club = await getUserClub(user.id);
      const clubDiscount = clubDiscountOf(subtotal - discount, club.percent);
      discount += clubDiscount;
      // فقط هزینه‌ی پست پیشتاز به سفارش اضافه می‌شود؛ تیپاکس و پیک پس‌کرایه‌اند
      const shippingCost = shipping.cost;
      const total = subtotal - discount + shippingCost;

      let order: typeof orders.$inferSelect | undefined;
      for (let i = 0; i < 6 && !order; i++) {
        try {
          const [o] = await tx
            .insert(orders)
            .values({
              code: genOrderCode(),
              userId: user?.id ?? null,
              customerName: name,
              phone,
              province,
              city,
              address,
              postalCode: postal,
              note,
              paymentMethod,
              paymentStatus: "unpaid",
              status: "pending",
              subtotal,
              shippingMethod: shipping.id,
              shippingCost,
              discount,
              clubDiscount,
              couponCode,
              total,
            })
            .onConflictDoNothing()
            .returning();
          order = o;
        } catch {}
      }
      if (!order) throw new OrderError("ثبت سفارش با خطا مواجه شد، دوباره تلاش کنید.");

      if (couponId)
        await tx.insert(couponUsages).values({ couponId, userId: user.id, orderId: order.id, amount: discount - clubDiscount });
      await tx.insert(orderItems).values(
        lines.map((l) => ({
          orderId: order!.id,
          productId: l.prod.id,
          name: l.prod.name,
          design: l.design,
          color: l.color,
          size: l.size,
          image: l.prod.images[0] ?? "",
          price: l.unit,
          costPrice: l.prod.costPrice,
          quantity: l.qty,
        })),
      );
      for (const l of lines) {
        await applyStock(tx, { productId: l.prod.id, delta: -l.qty, type: "sale", ref: order.code, note: "ثبت سفارش" });
        await tx
          .update(products)
          .set({ soldCount: sql`${products.soldCount} + ${l.qty}` })
          .where(eq(products.id, l.prod.id));
      }
      return order.code;
    });
    // موجودی تغییر کرده؛ کش صفحات عمومی باطل می‌شود
    try { refreshShop(); } catch {}
    // اگر درگاه متصل باشد، مشتری مستقیم به درگاه می‌رود؛ در غیر این صورت صفحه‌ی نتیجه‌ی سفارش نمایش داده می‌شود
    if (gatewayEnabled()) {
      const [o] = await db.select().from(orders).where(eq(orders.code, code)).limit(1);
      const pay = o ? await initiatePayment(o) : null;
      if (pay?.ok) return { ok: true, code, payUrl: pay.url };
    }
    return { ok: true, code };
  } catch (e) {
    if (e instanceof OrderError) return { ok: false, message: e.message };
    console.error("[order] placeOrder failed:", e);
    return { ok: false, message: "خطا در ثبت سفارش. لطفاً دوباره تلاش کنید." };
  }
}
