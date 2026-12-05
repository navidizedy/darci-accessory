import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { products, stockMovements } from "@/db/schema";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** آستانه‌ی هشدار کم‌موجودی در کل سایت */
export const LOW_STOCK = 5;

export const MOVEMENT_TYPES: Record<string, { label: string; tone: string }> = {
  initial: { label: "موجودی اولیه", tone: "blue" },
  receive: { label: "ورود کالا (خرید)", tone: "green" },
  return: { label: "مرجوعی", tone: "green" },
  release: { label: "برگشت به انبار (پایان مهلت پرداخت)", tone: "green" },
  sale: { label: "فروش (سفارش)", tone: "red" },
  damaged: { label: "ضایعات / آسیب‌دیده", tone: "red" },
  adjust: { label: "اصلاح موجودی (انبارگردانی)", tone: "amber" },
  edit: { label: "ویرایش دستی", tone: "amber" },
};

/**
 * تغییر موجودی یک محصول به‌همراه ثبت در دفتر گردش انبار.
 * delta مثبت = ورود، منفی = خروج. موجودی هرگز منفی نمی‌شود.
 * وضعیت «موجود/ناموجود» هم مثل قبل هماهنگ می‌شود (صفر ⇒ ناموجود، شارژ از صفر ⇒ موجود).
 */
export async function applyStock(
  tx: Tx,
  o: { productId: number; delta: number; type: string; note?: string; ref?: string; userId?: number | null },
): Promise<{ before: number; after: number } | null> {
  const [cur] = await tx
    .select({ stock: products.stock, isActive: products.isActive })
    .from(products)
    .where(eq(products.id, o.productId))
    .for("update");
  if (!cur) return null;
  const after = Math.max(0, cur.stock + o.delta);
  const isActive = after <= 0 ? false : cur.stock <= 0 ? true : cur.isActive;
  await tx.update(products).set({ stock: after, isActive }).where(eq(products.id, o.productId));
  if (after !== cur.stock)
    await tx.insert(stockMovements).values({
      productId: o.productId,
      type: o.type,
      delta: after - cur.stock,
      balance: after,
      note: o.note ?? "",
      ref: o.ref ?? "",
      userId: o.userId ?? null,
    });
  return { before: cur.stock, after };
}

/** تنظیم موجودی روی یک عدد مشخص (انبارگردانی)؛ اختلاف در دفتر گردش ثبت می‌شود */
export async function setStock(
  tx: Tx,
  o: { productId: number; stock: number; type: string; note?: string; ref?: string; userId?: number | null },
) {
  const [cur] = await tx.select({ stock: products.stock }).from(products).where(eq(products.id, o.productId)).for("update");
  if (!cur) return null;
  return applyStock(tx, { productId: o.productId, delta: o.stock - cur.stock, type: o.type, note: o.note, ref: o.ref, userId: o.userId });
}

export const soldCountDelta = (n: number) => sql`greatest(${products.soldCount} + ${n}, 0)`;
