"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { addresses, products, wishlists } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import {
  Check,
  cleanLine,
  cleanPhone,
  digitsOnly,
  field,
  parseInteger,
  type ActionState,
} from "@/lib/validation";

const pid = (fd: FormData, k = "id") => {
  const v = parseInteger(field(fd, k));
  return Number.isInteger(v) && v > 0 ? v : 0;
};

export async function saveAddress(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await getSessionUser();
  if (!me) return { ok: false, message: "ابتدا وارد شوید." };
  const c = new Check();
  const idRaw = field(fd, "id");
  const id = idRaw ? pid(fd) : 0;
  if (idRaw && !id) return { ok: false, message: "شناسه نامعتبر است." };
  const title = c.keep("title", cleanLine(field(fd, "title"), 30));
  const receiver = c.keep("receiver", cleanLine(field(fd, "receiver"), 60));
  const phone = c.keep("phone", cleanPhone(field(fd, "phone")));
  const province = c.keep("province", cleanLine(field(fd, "province"), 40));
  const city = c.keep("city", cleanLine(field(fd, "city"), 40));
  const address = c.keep("address", cleanLine(field(fd, "address"), 400));
  const postalCode = c.keep("postalCode", digitsOnly(field(fd, "postalCode")));
  c.personName("receiver", receiver, "نام گیرنده");
  c.phone("phone", phone);
  c.province("province", province);
  c.city("city", city);
  c.address("address", address);
  c.postalCode("postalCode", postalCode);
  if (!c.ok) return c.result();

  const existing = await db.select({ id: addresses.id }).from(addresses).where(eq(addresses.userId, me.id));
  if (!id && existing.length >= 10) return { ok: false, message: "حداکثر ۱۰ نشانی می‌توانید ذخیره کنید." };
  const isDefault = fd.get("isDefault") === "on" || (!id && existing.length === 0);
  if (isDefault) await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, me.id));
  const data = { title, receiver, phone, province, city, address, postalCode, isDefault };
  if (id) {
    const r = await db.update(addresses).set(data).where(and(eq(addresses.id, id), eq(addresses.userId, me.id))).returning({ id: addresses.id });
    if (!r.length) return { ok: false, message: "نشانی پیدا نشد." };
  } else await db.insert(addresses).values({ ...data, userId: me.id });
  revalidatePath("/panel/addresses");
  return { ok: true, message: "نشانی ذخیره شد.", values: id ? c.values : {} };
}

export async function deleteAddress(fd: FormData) {
  const me = await getSessionUser();
  const id = pid(fd);
  if (!me || !id) return;
  await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, me.id)));
  revalidatePath("/panel/addresses");
}

/* ---------- علاقه‌مندی‌ها ---------- */
export async function toggleWishlist(productId: number): Promise<{ ok: boolean; wished?: boolean; needLogin?: boolean }> {
  const me = await getSessionUser();
  if (!me) return { ok: false, needLogin: true };
  const id = Number(productId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false };
  const [ex] = await db.select({ id: wishlists.id }).from(wishlists).where(and(eq(wishlists.userId, me.id), eq(wishlists.productId, id))).limit(1);
  if (ex) {
    await db.delete(wishlists).where(eq(wishlists.id, ex.id));
    revalidatePath("/panel/wishlist");
    return { ok: true, wished: false };
  }
  const [p] = await db.select({ id: products.id }).from(products).where(eq(products.id, id)).limit(1);
  if (!p) return { ok: false };
  await db.insert(wishlists).values({ userId: me.id, productId: id }).onConflictDoNothing();
  revalidatePath("/panel/wishlist");
  return { ok: true, wished: true };
}

export async function removeWishlist(fd: FormData) {
  const me = await getSessionUser();
  const id = pid(fd, "productId");
  if (!me || !id) return;
  await db.delete(wishlists).where(and(eq(wishlists.userId, me.id), eq(wishlists.productId, id)));
  revalidatePath("/panel/wishlist");
}
