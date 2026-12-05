import { cache } from "react";
import { unstable_cache } from "next/cache";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "@/db";
import {
  articles,
  banners,
  categories,
  materials,
  productCategories,
  storyGroups,
  storySlides,
  products,
  reviews,
  settings,
  type Product,
} from "@/db/schema";
import { normalizeFa } from "@/lib/format";
import { ABOUT_TEXT, PRIVACY_TEXT, TERMS_TEXT } from "@/lib/default-pages";
import { SHOP_TAG, SHOP_TTL } from "@/lib/cache";
import { lowestPricing } from "@/lib/variants";

export const DEFAULT_SETTINGS = {
  shopName: "دارکی اکسسوری",
  shopNameEn: "Darci Accessory",
  tagline: "فروشگاه آنلاین ساعت و اکسسوری",
  announcement: "ارسال به سراسر ایران؛ پست پیشتاز ۱۴۰ هزار تومان · تیپاکس پس‌کرایه · پیک تهران و کرج",
  announcementLink: "/shop/تخفیف-خورده-ها",
  announcementBg: "#111111",
  announcementColor: "#ffffff",
  footerText: "دارکی اکسسوری؛ فروشگاه اکسسوری مردانه و ساعت مچی با ضمانت اصالت کالا و ارسال سریع به سراسر ایران.",
  logoUrl: "",
  // اطلاعات تماس را مدیر در «تنظیمات فروشگاه» وارد می‌کند؛ تا آن زمان نمایش داده نمی‌شود
  phone: "",
  email: "",
  address: "",
  workHours: "",
  instagram: "",
  telegram: "",
  aboutText: ABOUT_TEXT,
  termsText: TERMS_TEXT,
  privacyText: PRIVACY_TEXT,
};
export type ShopSettings = typeof DEFAULT_SETTINGS;

const loadSettings = unstable_cache(
  async (): Promise<ShopSettings> => {
    const rows = await db.select().from(settings);
    const out: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const r of rows) if (r.key in out) out[r.key] = r.value;
    return out as ShopSettings;
  },
  ["shop-settings"],
  { tags: [SHOP_TAG], revalidate: SHOP_TTL },
);
export const getSettings = cache(() => loadSettings());

export type ProductRow = Product & { categoryName: string | null; categorySlug: string | null };

export type ProductQuery = {
  q?: string;
  category?: string;
  categoryId?: number;
  min?: number;
  max?: number;
  inStock?: boolean;
  onSale?: boolean;
  material?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
  admin?: boolean;
  status?: string;
};

/** همه‌ی گزینه‌های یک گروه (رنگ، طرح یا سایز) ناموجود شده‌اند ⇒ کل محصول ناموجود است */
const optionsExhaustedSql = sql`(
  (jsonb_array_length(${products.colors}) > 0 and coalesce(jsonb_array_length(${products.soldOutOptions}->'colors'), 0) >= jsonb_array_length(${products.colors}))
  or (cardinality(${products.designs}) > 0 and coalesce(jsonb_array_length(${products.soldOutOptions}->'designs'), 0) >= cardinality(${products.designs}))
  or (cardinality(${products.sizes}) > 0 and coalesce(jsonb_array_length(${products.soldOutOptions}->'sizes'), 0) >= cardinality(${products.sizes}))
)`;
const availableSql = and(eq(products.isActive, true), gt(products.stock, 0), sql`not ${optionsExhaustedSql}`);

/** قیمت نهایی محصول (فقط قیمت تخفیفی معتبر یعنی کمتر از قیمت اصلی حساب می‌شود) */
export const effPrice = sql<number>`case when ${products.salePrice} > 0 and ${products.salePrice} < ${products.price} then ${products.salePrice} else ${products.price} end`;

/**
 * فیلتر اولیه‌ی «تخفیف‌خورده‌ها» در SQL: قیمت تخفیفی معتبر روی خود محصول یا روی یکی از رنگ‌ها/طرح‌ها.
 * فیلتر نهایی با همان تابعی انجام می‌شود که کارت محصول استفاده می‌کند (isDiscounted)، تا هرچه در لیست تخفیف‌هاست واقعاً تخفیف داشته باشد.
 */
const onSaleCandidateSql = sql`(
  (${products.salePrice} > 0 and ${products.salePrice} < ${products.price})
  or exists (select 1 from jsonb_array_elements(${products.colors}) c where coalesce((c->>'salePrice')::numeric, 0) > 0 and (c->>'salePrice')::numeric < coalesce((c->>'price')::numeric, 0))
  or exists (select 1 from jsonb_each(${products.designPrices}) d where coalesce((d.value->>'salePrice')::numeric, 0) > 0 and (d.value->>'salePrice')::numeric < coalesce((d.value->>'price')::numeric, 0))
)`;

/** آیا کارت این محصول تخفیف نشان می‌دهد؟ */
export function isDiscounted(p: Pick<Product, "price" | "salePrice" | "designs" | "designPrices" | "colors" | "sizes" | "soldOutOptions">) {
  return lowestPricing(p).off > 0;
}

export function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

/** ستون‌های لازم برای محاسبهٔ قیمت کارت محصول (بدون بارگذاری توضیحات و تصاویر) */
const LIGHT_COLS = {
  id: products.id,
  price: products.price,
  salePrice: products.salePrice,
  designs: products.designs,
  designPrices: products.designPrices,
  colors: products.colors,
  sizes: products.sizes,
  soldOutOptions: products.soldOutOptions,
};

/** شرط‌های SQL لیست محصولات (بدون فیلتر بازهٔ قیمت؛ آن بر پایهٔ قیمت نمایش‌داده‌شده روی کارت انجام می‌شود) */
function filterConds(opts: ProductQuery): (SQL | undefined)[] {
  const conds: (SQL | undefined)[] = [];
  if (opts.status === "available") conds.push(availableSql);
  if (opts.status === "out") conds.push(sql`not ${availableSql}`);
  if (opts.status === "low")
    conds.push(and(eq(products.isActive, true), gte(products.stock, 1), lte(products.stock, 5)));
  if (opts.q) {
    const term = `%${escapeLike(normalizeFa(opts.q))}%`;
    conds.push(
      or(
        ilike(products.name, term),
        ilike(products.description, term),
        ilike(products.sku, term),
        ilike(products.material, term),
        ilike(categories.name, term),
        sql`exists (select 1 from product_categories pc join categories pcc on pcc.id = pc.category_id where pc.product_id = ${products.id} and pcc.name ilike ${term})`,
      ),
    );
  }
  if (opts.category)
    conds.push(
      or(
        eq(categories.slug, opts.category),
        sql`exists (select 1 from product_categories pc join categories pcc on pcc.id = pc.category_id where pc.product_id = ${products.id} and pcc.slug = ${opts.category})`,
      ),
    );
  if (opts.categoryId)
    conds.push(
      or(
        eq(products.categoryId, opts.categoryId),
        sql`exists (select 1 from product_categories pc where pc.product_id = ${products.id} and pc.category_id = ${opts.categoryId})`,
      ),
    );
  if (opts.inStock) conds.push(availableSql);
  if (opts.onSale) conds.push(onSaleCandidateSql);
  if (opts.material) conds.push(eq(products.material, opts.material));
  return conds;
}

export async function listProducts(opts: ProductQuery) {
  const pageSize = opts.pageSize ?? 12;
  const conds = filterConds(opts);
  // پنل مدیریت همچنان با قیمت پایهٔ محصول فیلتر می‌شود؛ فروشگاه با قیمتی که روی کارت دیده می‌شود
  if (opts.admin) {
    if (opts.min) conds.push(gte(effPrice, opts.min));
    if (opts.max) conds.push(lte(effPrice, opts.max));
  }
  const where = and(...conds);

  let order: SQL[];
  switch (opts.sort) {
    case "price_asc":
      order = [asc(effPrice)];
      break;
    case "price_desc":
      order = [desc(effPrice)];
      break;
    case "bestselling":
      order = [desc(products.soldCount)];
      break;
    case "popular":
      order = [desc(products.viewCount)];
      break;
    case "discount":
      order = [
        sql`((${products.price} - ${effPrice})::float / nullif(${products.price}, 0)) desc`,
      ];
      break;
    case "oldest":
      order = [asc(products.createdAt)];
      break;
    case "stock_asc":
      order = [asc(products.stock)];
      break;
    case "name":
      order = [asc(products.name)];
      break;
    default:
      order = [desc(products.createdAt)];
  }

  const base = db
    .select({ p: products, categoryName: categories.name, categorySlug: categories.slug })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(where)
    .orderBy(...order, desc(products.id));
  const toRow = (r: { p: Product; categoryName: string | null; categorySlug: string | null }): ProductRow => ({
    ...r.p,
    categoryName: r.categoryName,
    categorySlug: r.categorySlug,
  });

  const priceSort = opts.sort === "price_asc" || opts.sort === "price_desc";
  const byCard = !opts.admin && (!!opts.onSale || !!opts.min || !!opts.max || priceSort);
  if (byCard) {
    // فیلتر قیمت، «تخفیف‌خورده‌ها» و مرتب‌سازی قیمت با همان قیمتی انجام می‌شود که روی کارت محصول دیده می‌شود
    // (ارزان‌ترین رنگ/طرح قابل خرید)، تا هر چه در بازه است واقعاً با قیمت نمایش‌داده‌شده بخواند.
    const light = await db
      .select(LIGHT_COLS)
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(where)
      .orderBy(...order, desc(products.id));
    const all = light
      .map((r) => ({ id: r.id, ...lowestPricing(r) }))
      .filter((r) => (!opts.onSale || r.off > 0) && (!opts.min || r.eff >= opts.min) && (!opts.max || r.eff <= opts.max));
    if (opts.sort === "price_asc") all.sort((x, y) => x.eff - y.eff || y.id - x.id);
    else if (opts.sort === "price_desc") all.sort((x, y) => y.eff - x.eff || y.id - x.id);
    else if (opts.sort === "discount") all.sort((x, y) => y.off - x.off);
    const total = all.length;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, opts.page ?? 1), pageCount);
    const ids = all.slice((page - 1) * pageSize, page * pageSize).map((r) => r.id);
    if (!ids.length) return { items: [] as ProductRow[], total, page, pageCount, pageSize };
    const full = await db
      .select({ p: products, categoryName: categories.name, categorySlug: categories.slug })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(inArray(products.id, ids));
    const byId = new Map(full.map((r) => [r.p.id, toRow(r)]));
    const items = ids.map((id) => byId.get(id)).filter((x): x is ProductRow => !!x);
    return { items, total, page, pageCount, pageSize };
  }

  const [{ total }] = await db
    .select({ total: count() })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(where);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, opts.page ?? 1), pageCount);
  const rows = await base.limit(pageSize).offset((page - 1) * pageSize);
  return { items: rows.map(toRow), total, page, pageCount, pageSize };
}

const loadCategories = unstable_cache(async () => {
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      description: categories.description,
      image: categories.image,
      sortOrder: categories.sortOrder,
      showOnHome: categories.showOnHome,
      homeTitle: categories.homeTitle,
      // محصولاتی که این دسته «دسته‌ی اصلی» یا یکی از دسته‌های دیگر آن‌هاست
      productCount: sql<number>`(select count(*) from products pr where pr.category_id = ${sql.raw('"categories"."id"')} or exists (select 1 from product_categories pc where pc.product_id = pr.id and pc.category_id = ${sql.raw('"categories"."id"')}))`.mapWith(Number),
    })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.id));
  return rows;
}, ["shop-categories"], { tags: [SHOP_TAG], revalidate: SHOP_TTL });
export const getCategories = cache(() => loadCategories());

export const getProductBySlug = cache(async (slug: string) => {
  const [row] = await db
    .select({ p: products, categoryName: categories.name, categorySlug: categories.slug })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.slug, slug))
    .limit(1);
  if (!row) return null;
  return { ...row.p, categoryName: row.categoryName, categorySlug: row.categorySlug } as ProductRow;
});

/** شناسه‌ی همه‌ی دسته‌های هر محصول (دسته‌ی اصلی اول) */
export async function getProductCategories(productIds: number[]) {
  const out = new Map<number, { id: number; name: string; slug: string }[]>();
  if (!productIds.length) return out;
  const [prim, extra] = await Promise.all([
    db
      .select({ pid: products.id, id: categories.id, name: categories.name, slug: categories.slug })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(inArray(products.id, productIds)),
    db
      .select({ pid: productCategories.productId, id: categories.id, name: categories.name, slug: categories.slug })
      .from(productCategories)
      .innerJoin(categories, eq(productCategories.categoryId, categories.id))
      .where(inArray(productCategories.productId, productIds))
      .orderBy(asc(productCategories.id)),
  ]);
  for (const r of [...prim, ...extra]) {
    const list = out.get(r.pid) ?? [];
    if (!list.some((x) => x.id === r.id)) list.push({ id: r.id, name: r.name, slug: r.slug });
    out.set(r.pid, list);
  }
  return out;
}

export async function getRelated(product: Product, limit = 4) {
  const cats = (await getProductCategories([product.id])).get(product.id) ?? [];
  if (!cats.length) return [];
  const ids = cats.map((c) => c.id);
  const rows = await db
    .select({ p: products, categoryName: categories.name, categorySlug: categories.slug })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(
      and(
        or(
          inArray(products.categoryId, ids),
          sql`exists (select 1 from product_categories pc where pc.product_id = ${products.id} and pc.category_id in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}))`,
        ),
        ne(products.id, product.id),
      ),
    )
    .orderBy(desc(products.soldCount))
    .limit(limit);
  return rows.map((r) => ({ ...r.p, categoryName: r.categoryName, categorySlug: r.categorySlug }) as ProductRow);
}

export async function getProductsByIds(ids: number[]) {
  if (!ids.length) return [];
  const rows = await db
    .select({ p: products, categoryName: categories.name, categorySlug: categories.slug })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(inArray(products.id, ids));
  return rows.map((r) => ({ ...r.p, categoryName: r.categoryName, categorySlug: r.categorySlug }) as ProductRow);
}

export async function getReviews(productId: number) {
  const rows = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.productId, productId), eq(reviews.approved, true)))
    .orderBy(desc(reviews.createdAt));
  const total = rows.length;
  const avg = total ? rows.reduce((s, r) => s + r.rating, 0) / total : 0;
  return { rows, total, avg };
}

/** گزینه‌های فیلتر «جنس» که مدیر تعریف کرده است (همراه با تعداد محصول) */
export async function getMaterials() {
  const rows = await db
    .select({
      id: materials.id,
      name: materials.name,
      sortOrder: materials.sortOrder,
      productCount: sql<number>`count(${products.id})`.mapWith(Number),
    })
    .from(materials)
    .leftJoin(products, eq(products.material, materials.name))
    .groupBy(materials.id)
    .orderBy(asc(materials.sortOrder), asc(materials.id));
  return rows;
}

/**
 * قیمت کارت همهٔ محصولاتی که با فیلترهای فعلی (جستجو، دسته‌بندی، موجود، تخفیف‌دار) می‌خوانند — «بدون» فیلتر بازهٔ قیمت.
 * پنل بازهٔ قیمت از این فهرست برای محدودهٔ اسلایدر، نمودار و شمارش آنی «نمایش N محصول» استفاده می‌کند.
 */
export async function getShopPrices(opts: Pick<ProductQuery, "q" | "category" | "inStock" | "onSale">): Promise<number[]> {
  const rows = await db
    .select(LIGHT_COLS)
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(and(...filterConds(opts as ProductQuery)));
  const out: number[] = [];
  for (const r of rows) {
    const pr = lowestPricing(r);
    if (opts.onSale && pr.off <= 0) continue;
    out.push(pr.eff);
  }
  return out;
}

export const getBanners = unstable_cache(
  async (placement: string) =>
    db
      .select({ id: banners.id, image: banners.image, mobileImage: banners.mobileImage, alt: banners.alt, link: banners.link })
      .from(banners)
      .where(and(eq(banners.placement, placement), eq(banners.isActive, true)))
      .orderBy(asc(banners.sortOrder), asc(banners.id)),
  ["shop-banners"],
  { tags: [SHOP_TAG], revalidate: SHOP_TTL },
);

export const getStories = unstable_cache(async () => {
  const groups = await db
    .select()
    .from(storyGroups)
    .where(eq(storyGroups.isActive, true))
    .orderBy(asc(storyGroups.sortOrder), asc(storyGroups.id));
  if (!groups.length) return [];
  const slides = await db
    .select()
    .from(storySlides)
    .where(inArray(storySlides.groupId, groups.map((g) => g.id)))
    .orderBy(asc(storySlides.sortOrder), asc(storySlides.id));
  return groups
    .map((g) => ({
      id: g.id,
      title: g.title,
      cover: g.cover,
      slides: slides
        .filter((x) => x.groupId === g.id)
        .map((x) => ({ id: x.id, image: x.image, caption: x.caption, link: x.link, likes: x.likes })),
    }))
    .filter((g) => g.slides.length > 0);
}, ["shop-stories"], { tags: [SHOP_TAG], revalidate: SHOP_TTL });

export async function listArticles(opts: { category?: string; page?: number; pageSize?: number; q?: string }) {
  const pageSize = opts.pageSize ?? 12;
  const conds: (SQL | undefined)[] = [eq(articles.isPublished, true)];
  if (opts.category) conds.push(eq(articles.category, opts.category));
  if (opts.q) conds.push(ilike(articles.title, `%${escapeLike(opts.q)}%`));
  const where = and(...conds);
  const [{ total }] = await db.select({ total: count() }).from(articles).where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, opts.page ?? 1), pageCount);
  const rows = await db
    .select({
      id: articles.id,
      title: articles.title,
      slug: articles.slug,
      excerpt: articles.excerpt,
      image: articles.image,
      category: articles.category,
      views: articles.views,
      createdAt: articles.createdAt,
    })
    .from(articles)
    .where(where)
    .orderBy(desc(articles.createdAt), desc(articles.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { items: rows, total, page, pageCount };
}

export async function getArticleCategories() {
  const rows = await db
    .selectDistinct({ category: articles.category })
    .from(articles)
    .where(eq(articles.isPublished, true));
  return rows.map((r) => r.category).filter(Boolean);
}

/**
 * داده‌ی صفحه‌ی اصلی در یک ورودی کش (۶۰ ثانیه یا تا تغییر مدیر).
 * خروجی کش JSON می‌شود، پس فقط فیلدهای ساده (بدون Date) برمی‌گردانیم.
 */
export const getHomeData = unstable_cache(
  async () => {
    const slim = (p: ProductRow) => ({
      id: p.id, slug: p.slug, name: p.name, images: p.images, price: p.price, salePrice: p.salePrice, stock: p.stock,
      isActive: p.isActive, designs: p.designs, designPrices: p.designPrices, colors: p.colors, sizes: p.sizes, soldOutOptions: p.soldOutOptions,
    });
    const cats = await loadCategories();
    const [discounted, newest, bestsellers, arts, sections] = await Promise.all([
      listProducts({ onSale: true, sort: "discount", pageSize: 10 }),
      listProducts({ sort: "newest", pageSize: 12 }),
      listProducts({ sort: "bestselling", pageSize: 12 }),
      listArticles({ pageSize: 6 }),
      Promise.all(
        cats
          .filter((c) => c.showOnHome)
          .map(async (c) => ({
            id: c.id, slug: c.slug, title: c.homeTitle || c.name,
            items: (await listProducts({ category: c.slug, sort: "newest", pageSize: 10 })).items.map(slim),
          })),
      ),
    ]);
    return {
      discounted: discounted.items.map(slim),
      newest: newest.items.map(slim),
      bestsellers: bestsellers.items.map(slim),
      articles: arts.items.map((a) => ({ id: a.id, slug: a.slug, title: a.title, excerpt: a.excerpt, image: a.image, createdAt: a.createdAt.toISOString() })),
      sections: sections.filter((x) => x.items.length > 0),
    };
  },
  ["shop-home"],
  { tags: [SHOP_TAG], revalidate: SHOP_TTL },
);
