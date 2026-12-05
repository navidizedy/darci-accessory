"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { stockNotifications } from "@/db/schema";
import { requireAdminAction } from "@/lib/auth";
import { parseInteger, field } from "@/lib/validation";

const pid = (fd: FormData, k = "id") => {
  const v = parseInteger(field(fd, k));
  return Number.isInteger(v) && v > 0 ? v : 0;
};

/** علامت‌زدن یک درخواست به‌عنوان «اطلاع داده شد» (یا برگرداندن به حالت در انتظار) */
export async function toggleNotifyRequest(fd: FormData) {
  await requireAdminAction("toggleNotifyRequest");
  const id = pid(fd);
  if (!id) return;
  const done = fd.get("done") === "1";
  await db.update(stockNotifications).set({ notifiedAt: done ? new Date() : null }).where(eq(stockNotifications.id, id));
  revalidatePath("/admin", "layout");
}

/** همه‌ی درخواست‌های در انتظارِ یک محصول را «اطلاع داده شد» می‌کند */
export async function notifyAllForProduct(fd: FormData) {
  await requireAdminAction("notifyAllForProduct");
  const productId = pid(fd, "productId");
  if (!productId) return;
  await db
    .update(stockNotifications)
    .set({ notifiedAt: new Date() })
    .where(and(eq(stockNotifications.productId, productId), isNull(stockNotifications.notifiedAt)));
  revalidatePath("/admin", "layout");
}

export async function deleteNotifyRequest(fd: FormData) {
  await requireAdminAction("deleteNotifyRequest");
  const id = pid(fd);
  if (!id) return;
  await db.delete(stockNotifications).where(eq(stockNotifications.id, id));
  revalidatePath("/admin", "layout");
}
