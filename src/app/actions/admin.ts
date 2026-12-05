"use server";

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { refreshShop } from "@/lib/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  categories,
  coupons,
  materials,
  orders,
  productCategories,
  products,
  reviews,
  settings,
  stockMovements,
} from "@/db/schema";
import { setStock } from "@/lib/stock";
import { requireAdminAction } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { tehranDayFromIso, tehranIsoDay } from "@/lib/tz";
import { isStockReserved, releaseOrderTx } from "@/lib/payment";
import type { ColorOpt, DesignPrices, FaqItem, SoldOut } from "@/lib/variants";
import { SETTINGS_FIELDS } from "@/lib/settings-fields";
import {
  Check,
  cleanLine,
  cleanText,
  field,
  isEmail,
  parseInteger,
  type ActionState,
} from "@/lib/validation";

const MAX_INT = 2_000_000_000;

/** شناسه‌ی عددی معتبر از فرم؛ در غیر این صورت ۰ */
const id = (fd: FormData) => {
  const v = parseInteger(field(fd, "id"));
  return Number.isInteger(v) && v > 0 ? v : 0;
};

/** آرایه‌ی JSON فرستاده‌شده از فرم مدیریت؛ ورودی نامعتبر ⇒ آرایه‌ی خالی */
function parseRows(raw: string): Record<string, unknown>[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x));
  } catch {
    return [];
  }
}

/* ---------------- products ---------------- */
export async function saveProduct(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdminAction("saveProduct");
  const c = new Check();
  const pidRaw = field(fd, "id");
  const pid = pidRaw ? id(fd) : 0;
  if (pidRaw && !pid) return { ok: false, message: "شناسه محصول نامعتبر است." };

  const name = c.keep("name", cleanLine(field(fd, "name"), 150));
  const slugIn = c.keep("slug", cleanLine(field(fd, "slug"), 120));
  const sku = c.keep("sku", cleanLine(field(fd, "sku"), 40));
  const description = c.keep("description", cleanText(field(fd, "description"), 5000));
  const shortDescription = c.keep("shortDescription", cleanText(field(fd, "shortDescription"), 600));
  const designsRaw = c.keep("designs", cleanText(field(fd, "designs"), 6000));
  const colorsRaw = c.keep("colors", cleanText(field(fd, "colors"), 6000));
  const sizesRaw = c.keep("sizes", cleanText(field(fd, "sizes"), 6000));
  const faqRaw = c.keep("faq", cleanText(field(fd, "faq"), 20000));
  const priceRaw = c.keep("price", cleanLine(field(fd, "price"), 15));
  const saleRaw = c.keep("salePrice", cleanLine(field(fd, "salePrice"), 15));
  const costRaw = c.keep("costPrice", cleanLine(field(fd, "costPrice"), 15));
  const stockRaw = c.keep("stock", cleanLine(field(fd, "stock"), 8));

  c.length("name", name, "نام محصول", 2, 150);
  c.required("name", name, "نام محصول");
  c.slug("slug", slugIn);
  c.ref("sku", sku, "کد محصول");
  const price = c.int("price", priceRaw, "قیمت", 1000, MAX_INT);
  const stock = c.int("stock", stockRaw, "موجودی انبار", 0, 1_000_000);
  let costPrice = 0;
  if (costRaw) {
    const cp = c.int("costPrice", costRaw, "قیمت خرید", 0, MAX_INT);
    if (Number.isFinite(cp)) costPrice = cp;
  }
  let salePrice: number | null = null;
  if (saleRaw) {
    const sp = c.int("salePrice", saleRaw, "قیمت با تخفیف", 1, MAX_INT);
    if (Number.isFinite(sp)) {
      if (Number.isFinite(price) && sp >= price) c.fail("salePrice", "قیمت با تخفیف باید کمتر از قیمت اصلی باشد.");
      else salePrice = sp;
    }
  }

  // طرح‌ها: [{ name, price?, salePrice? }]؛ قیمت اختصاصی هر طرح اختیاری است
  const designs: string[] = [];
  const designPrices: DesignPrices = {};
  const soldOutOptions: SoldOut = { colors: [], designs: [], sizes: [] };
  for (const row of parseRows(designsRaw)) {
    const dn = cleanLine(String(row.name ?? ""), 40);
    if (!dn || designs.includes(dn)) continue;
    designs.push(dn);
    if (row.soldOut === true) soldOutOptions.designs.push(dn);
    const dp = parseInteger(cleanLine(String(row.price ?? ""), 15));
    const ds = parseInteger(cleanLine(String(row.salePrice ?? ""), 15));
    if (Number.isFinite(dp) && dp > 0) {
      if (dp < 1000 || dp > MAX_INT) c.fail("designs", `قیمت طرح «${dn}» معتبر نیست.`);
      else if (Number.isFinite(ds) && ds > 0 && ds >= dp) c.fail("designs", `قیمت با تخفیف طرح «${dn}» باید کمتر از قیمت آن باشد.`);
      else designPrices[dn] = { price: dp, salePrice: Number.isFinite(ds) && ds > 0 ? ds : null };
    }
  }
  if (designs.length > 30) c.fail("designs", "حداکثر ۳۰ طرح مجاز است.");

  // رنگ‌ها: [{ name, hex, price?, salePrice?, soldOut? }]؛ قیمت اختصاصی هر رنگ اختیاری است
  const colors: ColorOpt[] = [];
  for (const row of parseRows(colorsRaw)) {
    const cn = cleanLine(String(row.name ?? ""), 30);
    if (!cn || colors.some((x) => x.name === cn)) continue;
    const hex = String(row.hex ?? "").trim();
    const opt: ColorOpt = { name: cn, hex: /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toLowerCase() : "#cccccc" };
    const cp = parseInteger(cleanLine(String(row.price ?? ""), 15));
    const cs = parseInteger(cleanLine(String(row.salePrice ?? ""), 15));
    if (Number.isFinite(cp) && cp > 0) {
      if (cp < 1000 || cp > MAX_INT) c.fail("colors", `قیمت رنگ «${cn}» معتبر نیست.`);
      else if (Number.isFinite(cs) && cs > 0 && cs >= cp) c.fail("colors", `قیمت با تخفیف رنگ «${cn}» باید کمتر از قیمت آن باشد.`);
      else {
        opt.price = cp;
        opt.salePrice = Number.isFinite(cs) && cs > 0 ? cs : null;
      }
    }
    colors.push(opt);
    if (row.soldOut === true) soldOutOptions.colors.push(cn);
  }
  if (colors.length > 20) c.fail("colors", "حداکثر ۲۰ رنگ مجاز است.");

  // سایزها: [{ name, soldOut? }] (یا متن ساده با یک سایز در هر خط)
  const sizes: string[] = [];
  const sizeRows = sizesRaw.trim().startsWith("[")
    ? parseRows(sizesRaw)
    : sizesRaw.split("\n").map((x) => ({ name: x, soldOut: false }));
  for (const row of sizeRows) {
    const zn = cleanLine(String(row.name ?? ""), 30);
    if (!zn || sizes.includes(zn)) continue;
    sizes.push(zn);
    if (row.soldOut === true) soldOutOptions.sizes.push(zn);
  }
  if (sizes.length > 30) c.fail("sizes", "حداکثر ۳۰ سایز مجاز است.");

  // پرسش‌های متداول: [{ q, a }]؛ ردیف ناقص نادیده گرفته می‌شود
  const faq: FaqItem[] = [];
  for (const row of parseRows(faqRaw)) {
    const q = cleanLine(String(row.q ?? ""), 200);
    const a = cleanText(String(row.a ?? ""), 2000);
    if (q && a) faq.push({ q, a });
  }
  if (faq.length > 30) c.fail("faq", "حداکثر ۳۰ پرسش مجاز است.");

  let images: string[] = [];
  try {
    const parsed = JSON.parse(field(fd, "images") || "[]");
    if (Array.isArray(parsed)) images = parsed.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean);
  } catch {}
  if (images.length === 0) c.fail("images", "حداقل یک تصویر برای محصول اضافه کنید.");
  else if (images.length > 10) c.fail("images", "حداکثر ۱۰ تصویر برای هر محصول مجاز است.");
  else if (images.some((u) => !/^(\/(?!\/)[A-Za-z0-9_\-./%~]*|https?:\/\/[^\s<>"'`\\]+)$/i.test(u) || u.length > 500 || u.includes("..")))
    c.fail("images", "آدرس یکی از تصاویر معتبر نیست.");

  // چند دسته‌بندی: اولین دسته‌ی انتخاب‌شده «دسته‌ی اصلی» است
  const catIds: number[] = [];
  for (const raw of fd.getAll("categoryIds")) {
    const n = parseInteger(String(raw));
    if (Number.isInteger(n) && n > 0 && !catIds.includes(n)) catIds.push(n);
  }
  if (catIds.length === 0) c.fail("categoryIds", "حداقل یک دسته‌بندی برای محصول انتخاب کنید.");
  else if (catIds.length > 20) c.fail("categoryIds", "حداکثر ۲۰ دسته‌بندی برای هر محصول مجاز است.");
  else if (catIds.length) {
    const found = await db.select({ id: categories.id }).from(categories).where(inArray(categories.id, catIds));
    if (found.length !== catIds.length) c.fail("categoryIds", "یکی از دسته‌بندی‌های انتخاب‌شده معتبر نیست.");
  }
  const catId: number | null = catIds[0] ?? null;
  if (!c.ok) return c.result();

  let slug = slugify(slugIn || name);
  if (!slug) slug = `product-${Date.now()}`;
  const dup = await db
    .select({ id: products.id })
    .from(products)
    .where(pid ? and(eq(products.slug, slug), ne(products.id, pid)) : eq(products.slug, slug))
    .limit(1);
  if (dup.length) slug = `${slug}-${Math.floor(Math.random() * 900 + 100)}`;

  const wantsAvailable = fd.get("isActive") === "on";
  const data = {
    name,
    slug,
    sku,
    description,
    shortDescription,
    designs,
    designPrices,
    colors,
    sizes,
    soldOutOptions,
    faq,
    price,
    salePrice,
    costPrice,
    stock,
    categoryId: catId,
    images,
    // isActive = «موجود بودن» محصول
    isActive: wantsAvailable && stock > 0,
  };
  await db.transaction(async (tx) => {
    let savedId = pid;
    if (pid) {
      const [old] = await tx.select({ stock: products.stock }).from(products).where(eq(products.id, pid)).for("update");
      await tx.update(products).set(data).where(eq(products.id, pid));
      if (old && old.stock !== stock)
        await tx.insert(stockMovements).values({
          productId: pid, type: "edit", delta: stock - old.stock, balance: stock, note: "ویرایش محصول", userId: admin.id,
        });
    } else {
      const [created] = await tx.insert(products).values(data).returning({ id: products.id });
      savedId = created.id;
      if (stock > 0)
        await tx.insert(stockMovements).values({
          productId: created.id, type: "initial", delta: stock, balance: stock, note: "ثبت محصول جدید", userId: admin.id,
        });
    }
    await tx.delete(productCategories).where(eq(productCategories.productId, savedId));
    if (catIds.length) await tx.insert(productCategories).values(catIds.map((categoryId) => ({ productId: savedId, categoryId })));
  });
  refreshShop();
  redirect("/admin/products?saved=1");
}

export async function deleteProduct(fd: FormData) {
  await requireAdminAction("deleteProduct");
  if (!id(fd)) return;
  await db.delete(products).where(eq(products.id, id(fd)));
  refreshShop();
}

export async function toggleProduct(fd: FormData) {
  await requireAdminAction("toggleProduct");
  const which = field(fd, "field");
  if (!id(fd) || which !== "isActive") return;
  // تغییر وضعیت موجود / ناموجود؛ محصول بدون موجودی انبار را نمی‌توان «موجود» کرد
  await db
    .update(products)
    .set({ isActive: sql`case when ${products.isActive} then false else ${products.stock} > 0 end` })
    .where(eq(products.id, id(fd)));
  refreshShop();
}

export async function quickStock(fd: FormData) {
  const admin = await requireAdminAction("quickStock");
  const stock = parseInteger(field(fd, "stock"));
  if (!id(fd) || !Number.isFinite(stock) || stock < 0 || stock > 1_000_000) return;
  await db.transaction((tx) =>
    // موجودی صفر ⇒ ناموجود؛ شارژ مجدد از صفر ⇒ دوباره موجود
    setStock(tx, { productId: id(fd), stock, type: "edit", note: "ویرایش سریع از لیست محصولات", userId: admin.id }),
  );
  refreshShop();
}

/* ---------------- categories ---------------- */
export async function saveCategory(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("saveCategory");
  const c = new Check();
  const cidRaw = field(fd, "id");
  const cid = cidRaw ? id(fd) : 0;
  if (cidRaw && !cid) return { ok: false, message: "شناسه دسته‌بندی نامعتبر است." };
  const name = c.keep("name", cleanLine(field(fd, "name"), 60));
  const slugIn = c.keep("slug", cleanLine(field(fd, "slug"), 80));
  const image = c.keep("image", cleanLine(field(fd, "image"), 500));
  const sortRaw = c.keep("sortOrder", cleanLine(field(fd, "sortOrder"), 6));
  c.required("name", name, "نام دسته‌بندی");
  if (name) c.length("name", name, "نام دسته‌بندی", 2, 60);
  c.slug("slug", slugIn);
  c.url("image", image, "آدرس تصویر");
  const sortOrder = sortRaw ? c.int("sortOrder", sortRaw, "ترتیب نمایش", 0, 9999) : 0;
  if (!c.ok) return c.result();

  let slug = slugify(slugIn || name) || `cat-${Date.now()}`;
  const dup = await db
    .select({ id: categories.id })
    .from(categories)
    .where(cid ? and(eq(categories.slug, slug), ne(categories.id, cid)) : eq(categories.slug, slug))
    .limit(1);
  if (dup.length) slug = `${slug}-${Math.floor(Math.random() * 900 + 100)}`;
  const homeTitle = cleanLine(field(fd, "homeTitle"), 80);
  const data = { name, slug, image, sortOrder, showOnHome: fd.get("showOnHome") === "on", homeTitle };
  if (cid) await db.update(categories).set(data).where(eq(categories.id, cid));
  else await db.insert(categories).values(data);
  refreshShop();
  return { ok: true, message: "ذخیره شد." };
}

export async function deleteCategory(fd: FormData) {
  await requireAdminAction("deleteCategory");
  if (!id(fd)) return;
  await db.delete(categories).where(eq(categories.id, id(fd)));
  refreshShop();
}

/* ---------------- materials (فیلتر جنس) ---------------- */
export async function saveMaterial(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("saveMaterial");
  const c = new Check();
  const midRaw = field(fd, "id");
  const mid = midRaw ? id(fd) : 0;
  if (midRaw && !mid) return { ok: false, message: "شناسه نامعتبر است." };
  const name = c.keep("name", cleanLine(field(fd, "name"), 60));
  const sortRaw = c.keep("sortOrder", cleanLine(field(fd, "sortOrder"), 6));
  c.required("name", name, "عنوان جنس");
  if (name) c.length("name", name, "عنوان جنس", 2, 60);
  const sortOrder = sortRaw ? c.int("sortOrder", sortRaw, "ترتیب نمایش", 0, 9999) : 0;
  if (!c.ok) return c.result();

  const [dup] = await db
    .select({ id: materials.id })
    .from(materials)
    .where(mid ? and(eq(materials.name, name), ne(materials.id, mid)) : eq(materials.name, name))
    .limit(1);
  if (dup) return { ok: false, message: "این جنس قبلاً ثبت شده است.", errors: { name: "این جنس قبلاً ثبت شده است." }, values: c.values };

  if (mid) {
    await db.transaction(async (tx) => {
      const [old] = await tx.select().from(materials).where(eq(materials.id, mid)).for("update");
      if (!old) return;
      await tx.update(materials).set({ name, sortOrder }).where(eq(materials.id, mid));
      // با تغییر عنوان، محصولات مرتبط هم به‌روز می‌شوند تا فیلتر از کار نیفتد
      if (old.name !== name) await tx.update(products).set({ material: name }).where(eq(products.material, old.name));
    });
  } else {
    await db.insert(materials).values({ name, sortOrder });
  }
  refreshShop();
  return { ok: true, message: mid ? "ذخیره شد." : "جنس جدید اضافه شد." };
}

export async function deleteMaterial(fd: FormData) {
  await requireAdminAction("deleteMaterial");
  if (!id(fd)) return;
  // محصولات همان مقدار جنس خود را (به‌عنوان مشخصات) نگه می‌دارند؛ فقط از فهرست فیلتر حذف می‌شود
  await db.delete(materials).where(eq(materials.id, id(fd)));
  refreshShop();
}

/* ---------------- orders ---------------- */
/**
 * مدیریت سفارش: وضعیت پرداخت توسط درگاه و به‌صورت خودکار تعیین می‌شود و اینجا قابل ویرایش نیست.
 * مدیر فقط مراحل اجرای سفارش (پردازش ← ارسال ← تحویل) را مدیریت می‌کند. امکان لغو سفارش وجود ندارد.
 */
export async function updateOrder(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("updateOrder");
  const c = new Check();
  const oid = id(fd);
  if (!oid) return { ok: false, message: "شناسه سفارش نامعتبر است." };
  const status = field(fd, "status");
  c.keep("status", status);
  if (!["pending", "processing", "shipped", "delivered"].includes(status)) c.fail("status", "وضعیت سفارش معتبر نیست.");
  if (!c.ok) return c.result();

  const problems: { field: string; msg: string }[] = [];
  await db.transaction(async (tx) => {
    const [o] = await tx.select().from(orders).where(eq(orders.id, oid)).for("update");
    if (!o) return void problems.push({ field: "", msg: "سفارش پیدا نشد." });
    if (status === "pending" && o.status !== "pending")
      return void problems.push({ field: "status", msg: "سفارش را نمی‌توان به «در انتظار پرداخت» برگرداند." });
    if (["processing", "shipped", "delivered"].includes(status) && o.paymentStatus !== "paid")
      return void problems.push({ field: "status", msg: "تا پرداخت توسط درگاه تأیید نشود، سفارش وارد مرحله‌ی پردازش و ارسال نمی‌شود." });
    await tx.update(orders).set({ status }).where(eq(orders.id, oid));
  });
  if (problems.length) {
    const p = problems[0];
    return { ok: false, message: p.msg, errors: p.field ? { [p.field]: p.msg } : undefined, values: c.values };
  }
  revalidatePath("/admin", "layout");
  refreshShop();
  return { ok: true, message: "تغییرات ذخیره شد.", values: c.values };
}

export async function deleteOrder(fd: FormData) {
  const admin = await requireAdminAction("deleteOrder");
  if (!id(fd)) return;
  await db.transaction(async (tx) => {
    const [o] = await tx.select().from(orders).where(eq(orders.id, id(fd))).for("update");
    if (!o) return;
    // سفارش پرداخت‌شده حذف نمی‌شود
    if (o.paymentStatus === "paid") return;
    // سفارش پرداخت‌نشده‌ی دارای رزرو: موجودی و کد تخفیف آزاد می‌شود
    if (isStockReserved(o)) await releaseOrderTx(tx, o, "حذف سفارش توسط مدیر", admin.id);
    await tx.delete(orders).where(eq(orders.id, o.id));
  });
  revalidatePath("/admin", "layout");
  refreshShop();
  redirect("/admin/orders");
}

/* ---------------- reviews ---------------- */
export async function setReviewApproval(fd: FormData) {
  await requireAdminAction("setReviewApproval");
  if (!id(fd)) return;
  await db.update(reviews).set({ approved: fd.get("approve") === "1" }).where(eq(reviews.id, id(fd)));
  revalidatePath("/admin", "layout");
}
export async function deleteReview(fd: FormData) {
  await requireAdminAction("deleteReview");
  if (!id(fd)) return;
  await db.delete(reviews).where(eq(reviews.id, id(fd)));
  revalidatePath("/admin", "layout");
}

/* ---------------- coupons ---------------- */
export async function saveCoupon(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("saveCoupon");
  const c = new Check();
  const cid = id(fd);
  const code = c.keep("code", cleanLine(field(fd, "code"), 30).toUpperCase().replace(/\s+/g, ""));
  const description = c.keep("description", cleanLine(field(fd, "description"), 120));
  const type = c.keep("type", field(fd, "type") === "fixed" ? "fixed" : "percent");
  const valueRaw = c.keep("value", cleanLine(field(fd, "value"), 12));
  const maxDiscRaw = c.keep("maxDiscount", cleanLine(field(fd, "maxDiscount"), 12));
  const minRaw = c.keep("minOrder", cleanLine(field(fd, "minOrder"), 12));
  const maxUsesRaw = c.keep("maxUses", cleanLine(field(fd, "maxUses"), 8));
  const perUserRaw = c.keep("perUserLimit", cleanLine(field(fd, "perUserLimit"), 3)) || "1";
  const start = c.keep("startsAt", cleanLine(field(fd, "startsAt"), 10));
  const exp = c.keep("expiresAt", cleanLine(field(fd, "expiresAt"), 10));
  const excludeDiscounted = fd.get("excludeDiscounted") === "on";
  const firstOrderOnly = fd.get("firstOrderOnly") === "on";

  c.couponCode("code", code);
  const value = type === "percent" ? c.int("value", valueRaw, "درصد تخفیف", 1, 100) : c.int("value", valueRaw, "مبلغ تخفیف", 1000, MAX_INT);
  const minOrder = minRaw ? c.int("minOrder", minRaw, "حداقل مبلغ سفارش", 0, MAX_INT) : 0;
  const maxUses = maxUsesRaw ? c.int("maxUses", maxUsesRaw, "حداکثر دفعات استفاده", 1, 10_000_000) : null;
  const perUserLimit = c.int("perUserLimit", perUserRaw, "سقف استفاده‌ی هر کاربر", 1, 100);
  const maxDiscount = type === "percent" && maxDiscRaw ? c.int("maxDiscount", maxDiscRaw, "سقف مبلغ تخفیف", 1000, MAX_INT) : null;
  if (type === "fixed" && minOrder > 0 && value > minOrder) c.fail("value", "مبلغ تخفیف نباید از حداقل مبلغ سفارش بیشتر باشد.");

  const [prev] = cid ? await db.select().from(coupons).where(eq(coupons.id, cid)).limit(1) : [];
  if (cid && !prev) return { ok: false, message: "این کد تخفیف دیگر وجود ندارد.", values: c.values };
  if (prev && maxUses !== null && maxUses < prev.usedCount) c.fail("maxUses", `تاکنون ${prev.usedCount} بار از این کد استفاده شده؛ سقف نمی‌تواند کمتر باشد.`);

  const parseDay = (v: string, end: boolean) => {
    return tehranDayFromIso(v, end);
  };
  const dayStr = (d: Date | null | undefined) => (d ? tehranIsoDay(d) : "");
  let startsAt: Date | null = null;
  let expiresAt: Date | null = null;
  if (start) {
    startsAt = parseDay(start, false);
    if (!startsAt) c.fail("startsAt", "تاریخ شروع معتبر نیست.");
  }
  if (exp) {
    expiresAt = parseDay(exp, true);
    if (!expiresAt) c.fail("expiresAt", "تاریخ انقضا معتبر نیست.");
    else if (expiresAt.getTime() < Date.now() && exp !== dayStr(prev?.expiresAt)) c.fail("expiresAt", "تاریخ انقضا نمی‌تواند در گذشته باشد.");
    else if (startsAt && expiresAt.getTime() < startsAt.getTime()) c.fail("expiresAt", "تاریخ انقضا باید بعد از تاریخ شروع باشد.");
  }
  if (!c.ok) return c.result();

  const [ex] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
  if (ex && ex.id !== cid) return { ok: false, message: "این کد قبلاً ثبت شده است.", errors: { code: "این کد قبلاً ثبت شده است." }, values: c.values };
  const data = { code, description, type, value, maxDiscount, minOrder, maxUses, perUserLimit, excludeDiscounted, firstOrderOnly, startsAt, expiresAt };
  if (cid) await db.update(coupons).set(data).where(eq(coupons.id, cid));
  else await db.insert(coupons).values(data);
  revalidatePath("/admin/coupons");
  return { ok: true, message: cid ? "تغییرات کد تخفیف ذخیره شد." : "کد تخفیف ساخته شد." };
}
export async function toggleCoupon(fd: FormData) {
  await requireAdminAction("toggleCoupon");
  if (!id(fd)) return;
  await db.update(coupons).set({ isActive: sql`not ${coupons.isActive}` }).where(eq(coupons.id, id(fd)));
  revalidatePath("/admin/coupons");
}
export async function deleteCoupon(fd: FormData) {
  await requireAdminAction("deleteCoupon");
  if (!id(fd)) return;
  await db.delete(coupons).where(eq(coupons.id, id(fd)));
  revalidatePath("/admin/coupons");
}

/* ---------------- settings ---------------- */
export async function saveSettings(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("saveSettings");
  const c = new Check();
  const entries: { key: string; value: string }[] = [];
  for (const f of SETTINGS_FIELDS) {
    const raw = f.area ? cleanText(field(fd, f.key), f.max) : cleanLine(field(fd, f.key), f.max);
    let v = c.keep(f.key, f.kind === "email" ? raw.toLowerCase() : f.kind === "handle" ? raw.replace(/^@/, "") : raw);
    if (f.required && !v) c.fail(f.key, `${f.label} را وارد کنید.`);
    else if (v && f.min && v.length < f.min) c.fail(f.key, `${f.label} باید حداقل ${f.min} کاراکتر باشد.`);
    if (f.kind === "email" && v && !isEmail(v)) c.fail(f.key, "ایمیل واردشده معتبر نیست.");
    if (f.kind === "handle") c.handle(f.key, v, f.label);
    if (f.kind === "color" && v && !/^#[0-9a-fA-F]{6}$/.test(v)) c.fail(f.key, "رنگ باید به شکل #RRGGBB باشد.");
    if ((f.kind === "url" || f.kind === "image") && v && !(v.startsWith("/") && !v.startsWith("//") ? true : /^https?:\/\/[^\s"'<>]+$/i.test(v)))
      c.fail(f.key, "آدرس معتبر نیست (با / یا https:// شروع شود).");
    if (f.kind === "int" && v) {
      const n = Number(v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));
      if (!Number.isInteger(n) || n < 2 || n > 12) c.fail(f.key, "عددی بین ۲ تا ۱۲ وارد کنید.");
    }
    if (f.kind === "phone" && v && !/^[0-9۰-۹+\-\s()]{5,30}$/.test(field(fd, f.key).trim()))
      c.fail(f.key, "تلفن فقط می‌تواند شامل عدد، فاصله، + و - باشد.");
    if (f.kind === "phone") v = cleanPhoneDisplay(field(fd, f.key));
    entries.push({ key: f.key, value: v });
  }
  if (!c.ok) return c.result();
  for (const e of entries)
    await db.insert(settings).values(e).onConflictDoUpdate({ target: settings.key, set: { value: e.value } });
  refreshShop();
  return { ok: true, message: "تنظیمات ذخیره شد." };
}

/** تلفن ثابت را همان‌طور که مدیر نوشته (ارقام فارسی یا لاتین) نگه می‌دارد و فقط پاک‌سازی می‌کند */
function cleanPhoneDisplay(v: string) {
  return v.replace(/[^0-9۰-۹+\-\s()]/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
}
