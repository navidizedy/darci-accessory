"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { refreshShop } from "@/lib/cache";
import { db } from "@/db";
import { articles, banners, clubLevels, settings, storyGroups, storySlides } from "@/db/schema";
import { CLUB_TOP_KEY } from "@/lib/club";
import { requireAdminAction } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { Check, cleanLine, cleanText, field, parseInteger, type ActionState } from "@/lib/validation";

const pid = (fd: FormData, k = "id") => {
  const v = parseInteger(field(fd, k));
  return Number.isInteger(v) && v > 0 ? v : 0;
};
const refresh = () => refreshShop();
const SAFE_URL = /^(\/(?!\/)[^\s"'<>\\]*|https?:\/\/[^\s"'<>\\]+)$/i;
const okUrl = (u: string) => !u || (SAFE_URL.test(u) && u.length <= 500 && !u.includes(".."));
const sortInt = (c: Check, v: string) => (v ? c.int("sortOrder", v, "ترتیب نمایش", 0, 9999) : 0);

/* ---------- banners ---------- */
export async function saveBanner(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("saveBanner");
  const c = new Check();
  const idRaw = field(fd, "id");
  const id = idRaw ? pid(fd) : 0;
  if (idRaw && !id) return { ok: false, message: "شناسه نامعتبر است." };
  const placement = c.keep("placement", cleanLine(field(fd, "placement"), 10));
  const image = c.keep("image", cleanLine(field(fd, "image"), 500));
  const mobileImage = c.keep("mobileImage", cleanLine(field(fd, "mobileImage"), 500));
  const alt = c.keep("alt", cleanLine(field(fd, "alt"), 150));
  const link = c.keep("link", cleanLine(field(fd, "link"), 500));
  const sortRaw = c.keep("sortOrder", cleanLine(field(fd, "sortOrder"), 6));
  if (!["hero", "world", "promo"].includes(placement)) c.fail("placement", "جایگاه نامعتبر است.");
  if (!image) c.fail("image", "تصویر بنر را انتخاب یا آپلود کنید.");
  else if (!okUrl(image)) c.fail("image", "آدرس تصویر معتبر نیست.");
  if (!okUrl(mobileImage)) c.fail("mobileImage", "آدرس تصویر موبایل معتبر نیست.");
  if (!okUrl(link)) c.fail("link", "لینک باید با / یا https:// شروع شود.");
  const sortOrder = sortInt(c, sortRaw);
  if (!c.ok) return c.result();
  const data = { placement, image, mobileImage, alt, link, sortOrder, isActive: fd.get("isActive") === "on" };
  if (id) await db.update(banners).set(data).where(eq(banners.id, id));
  else await db.insert(banners).values(data);
  refresh();
  return { ok: true, message: "بنر ذخیره شد.", values: id ? c.values : {} };
}
export async function deleteBanner(fd: FormData) {
  await requireAdminAction("deleteBanner");
  const id = pid(fd);
  if (id) await db.delete(banners).where(eq(banners.id, id));
  refresh();
}

/* ---------- stories ---------- */
export async function saveStory(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("saveStory");
  const c = new Check();
  const idRaw = field(fd, "id");
  const id = idRaw ? pid(fd) : 0;
  if (idRaw && !id) return { ok: false, message: "شناسه نامعتبر است." };
  const title = c.keep("title", cleanLine(field(fd, "title"), 30));
  const cover = c.keep("cover", cleanLine(field(fd, "cover"), 500));
  const sortRaw = c.keep("sortOrder", cleanLine(field(fd, "sortOrder"), 6));
  c.required("title", title, "عنوان");
  if (!cover) c.fail("cover", "تصویر کاور را انتخاب کنید.");
  else if (!okUrl(cover)) c.fail("cover", "آدرس تصویر معتبر نیست.");
  const sortOrder = sortInt(c, sortRaw);
  let slides: { image: string; caption: string; link: string }[] = [];
  try {
    const parsed: unknown = JSON.parse(field(fd, "slides") || "[]");
    if (Array.isArray(parsed))
      slides = parsed
        .map((s) => ({ image: cleanLine(s?.image, 500), caption: cleanLine(s?.caption, 150), link: cleanLine(s?.link, 500) }))
        .filter((s) => s.image);
  } catch {}
  if (slides.length === 0) c.fail("slides", "حداقل یک اسلاید با تصویر اضافه کنید.");
  else if (slides.length > 12) c.fail("slides", "حداکثر ۱۲ اسلاید مجاز است.");
  else if (slides.some((s) => !okUrl(s.image) || !okUrl(s.link))) c.fail("slides", "آدرس تصویر یا لینک یکی از اسلایدها معتبر نیست.");
  if (!c.ok) return c.result();
  const data = { title, cover, sortOrder, isActive: fd.get("isActive") === "on" };
  let gid = id;
  if (id) await db.update(storyGroups).set(data).where(eq(storyGroups.id, id));
  else gid = (await db.insert(storyGroups).values(data).returning({ id: storyGroups.id }))[0].id;
  await db.delete(storySlides).where(eq(storySlides.groupId, gid));
  await db.insert(storySlides).values(slides.map((s, i) => ({ ...s, groupId: gid, sortOrder: i })));
  refresh();
  return { ok: true, message: "استوری ذخیره شد.", values: id ? c.values : {} };
}
export async function deleteStory(fd: FormData) {
  await requireAdminAction("deleteStory");
  const id = pid(fd);
  if (id) await db.delete(storyGroups).where(eq(storyGroups.id, id));
  refresh();
}

/* ---------- articles ---------- */
export async function saveArticle(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("saveArticle");
  const c = new Check();
  const idRaw = field(fd, "id");
  const id = idRaw ? pid(fd) : 0;
  if (idRaw && !id) return { ok: false, message: "شناسه نامعتبر است." };
  const title = c.keep("title", cleanLine(field(fd, "title"), 160));
  const slugIn = c.keep("slug", cleanLine(field(fd, "slug"), 120));
  const excerpt = c.keep("excerpt", cleanLine(field(fd, "excerpt"), 300));
  const content = c.keep("content", cleanText(field(fd, "content"), 30000));
  const image = c.keep("image", cleanLine(field(fd, "image"), 500));
  const category = c.keep("category", cleanLine(field(fd, "category"), 60));
  c.required("title", title, "عنوان");
  if (title) c.length("title", title, "عنوان", 4, 160);
  c.slug("slug", slugIn);
  if (!content) c.fail("content", "متن مقاله را وارد کنید.");
  if (!okUrl(image)) c.fail("image", "آدرس تصویر معتبر نیست.");
  if (!c.ok) return c.result();
  let slug = slugify(slugIn || title) || `article-${Date.now()}`;
  const [dup] = await db.select({ id: articles.id }).from(articles).where(eq(articles.slug, slug)).limit(1);
  if (dup && dup.id !== id) slug = `${slug}-${Math.floor(Math.random() * 900 + 100)}`;
  const data = { title, slug, excerpt: excerpt || content.replace(/\s+/g, " ").slice(0, 160), content, image, category, isPublished: fd.get("isPublished") === "on" };
  if (id) await db.update(articles).set(data).where(eq(articles.id, id));
  else await db.insert(articles).values(data);
  refresh();
  return { ok: true, message: "مقاله ذخیره شد.", values: id ? c.values : {} };
}
export async function deleteArticle(fd: FormData) {
  await requireAdminAction("deleteArticle");
  const id = pid(fd);
  if (id) await db.delete(articles).where(eq(articles.id, id));
  refresh();
}

/* ---------- کلاب مشتریان ---------- */
export async function saveClubLevel(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("saveClubLevel");
  const c = new Check();
  const idRaw = field(fd, "id");
  const id = idRaw ? pid(fd) : 0;
  if (idRaw && !id) return { ok: false, message: "شناسه نامعتبر است." };
  const name = c.keep("name", cleanLine(field(fd, "name"), 30));
  const percentRaw = c.keep("percent", cleanLine(field(fd, "percent"), 3));
  const minRaw = c.keep("minSpent", cleanLine(field(fd, "minSpent"), 14));
  const color = c.keep("color", cleanLine(field(fd, "color"), 7));
  c.length("name", name, "نام لیگ", 2, 30);
  const percent = c.int("percent", percentRaw, "درصد تخفیف", 0, 90);
  const minSpent = c.int("minSpent", minRaw, "حداقل مجموع خرید", 0, 2_000_000_000);
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) c.fail("color", "رنگ باید به شکل #RRGGBB باشد.");
  if (!c.ok) return c.result();
  const data = { name, percent, minSpent, color, isActive: fd.get("isActive") === "on" };
  if (id) await db.update(clubLevels).set(data).where(eq(clubLevels.id, id));
  else await db.insert(clubLevels).values(data);
  revalidatePath("/panel", "layout");
  return { ok: true, message: "لیگ ذخیره شد.", values: id ? c.values : {} };
}

export async function deleteClubLevel(fd: FormData) {
  await requireAdminAction("deleteClubLevel");
  const id = pid(fd);
  if (id) await db.delete(clubLevels).where(eq(clubLevels.id, id));
  revalidatePath("/panel", "layout");
}

export async function saveClubTop(fd: FormData) {
  await requireAdminAction("saveClubTop");
  const value = fd.get("show") === "1" ? "1" : "0";
  await db.insert(settings).values({ key: CLUB_TOP_KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  revalidatePath("/panel", "layout");
}
