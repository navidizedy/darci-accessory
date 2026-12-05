"use server";

import { eq } from "drizzle-orm";
import { refreshShop } from "@/lib/cache";
import { db } from "@/db";
import { products } from "@/db/schema";
import { requireAdminAction } from "@/lib/auth";
import { applyStock, setStock } from "@/lib/stock";
import { Check, cleanLine, field, parseInteger, type ActionState } from "@/lib/validation";

const pid = (fd: FormData, k = "id") => {
  const v = parseInteger(field(fd, k));
  return Number.isInteger(v) && v > 0 ? v : 0;
};

/* ---------------- انبار ---------------- */
const ADJUST_TYPES = ["receive", "return", "damaged", "adjust"] as const;

export async function adjustStock(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdminAction("adjustStock");
  const c = new Check();
  const id = pid(fd);
  if (!id) return { ok: false, message: "محصول نامعتبر است." };
  const type = c.keep("type", cleanLine(field(fd, "type"), 10));
  const qtyRaw = c.keep("qty", cleanLine(field(fd, "qty"), 8));
  const note = c.keep("note", cleanLine(field(fd, "note"), 200));
  const ref = c.keep("ref", cleanLine(field(fd, "ref"), 60));
  if (!(ADJUST_TYPES as readonly string[]).includes(type)) c.fail("type", "نوع تغییر معتبر نیست.");
  const isSet = type === "adjust";
  const qty = c.int("qty", qtyRaw, isSet ? "موجودی شمارش‌شده" : "تعداد", isSet ? 0 : 1, 1_000_000);
  if (!c.ok) return c.result();

  let message = "";
  let error = "";
  await db.transaction(async (tx) => {
    const [cur] = await tx.select({ stock: products.stock }).from(products).where(eq(products.id, id)).for("update");
    if (!cur) {
      error = "محصول پیدا نشد.";
      return;
    }
    if (type === "damaged" && qty > cur.stock) {
      error = `تعداد ضایعات نمی‌تواند از موجودی فعلی (${cur.stock}) بیشتر باشد.`;
      return;
    }
    if (cur.stock + (type === "receive" || type === "return" ? qty : 0) > 1_000_000) {
      error = "موجودی نهایی نباید بیشتر از ۱٬۰۰۰٬۰۰۰ باشد.";
      return;
    }
    const base = { productId: id, type, note, ref, userId: admin.id };
    const r = isSet
      ? await setStock(tx, { ...base, stock: qty, note: note || "انبارگردانی" })
      : await applyStock(tx, { ...base, delta: type === "damaged" ? -qty : qty });
    message = r && r.before === r.after ? "موجودی تغییری نکرد." : `موجودی از ${r?.before} به ${r?.after} رسید.`;
  });
  if (error) return { ok: false, message: error, values: c.values };
  refreshShop();
  return { ok: true, message };
}
