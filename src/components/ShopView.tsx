import Link from "next/link";
import { ProductCard } from "./ProductCard";
import { ShopToolbar } from "./ShopToolbar";
import { CatChips } from "./CatChips";
import { LiveSearch } from "./LiveSearch";
import { Breadcrumbs, type Crumb } from "./Breadcrumbs";
import { VPagination } from "./VPagination";
import { getCategories, getShopPrices, listProducts } from "@/lib/queries";
import { priceScale } from "@/lib/price-filter";
import { SORT_OPTIONS } from "@/lib/shop-sorts";
import { cleanLine } from "@/lib/validation";
import { normalizeFa, toEn } from "@/lib/format";

export const SALE_SLUG = "تخفیف-خورده-ها";
const SORTS = SORT_OPTIONS;

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function ShopView({ slug, sp, focusSearch = false }: { slug?: string; sp: SP; focusSearch?: boolean }) {
  const q = cleanLine(one(sp.q), 60);
  const sortIn = one(sp.sort);
  const sort = SORTS.some(([k]) => k === sortIn) ? sortIn : "newest";
  const num = (v: string) => { const n = parseInt(toEn(v).replace(/\D/g, ""), 10); return Number.isFinite(n) && n > 0 && n < 2_000_000_000 ? n : 0; };
  const min = num(one(sp.min)), max = num(one(sp.max));
  const page = num(one(sp.page)) || 1;
  const sale = one(sp.sale) === "1" || slug === SALE_SLUG;
  const stock = one(sp.stock) === "1";

  const cats = await getCategories();
  const cat = slug && slug !== SALE_SLUG ? cats.find((c) => c.slug === slug) : undefined;
  if (slug && slug !== SALE_SLUG && !cat) return null;

  // قیمت کارت محصولات با سایر فیلترها (بدون بازهٔ قیمت): پایهٔ اسلایدر، نمودار و شمارش آنی پنل قیمت
  const prices = await getShopPrices({ q: q ? normalizeFa(q) : undefined, category: cat?.slug, inStock: stock || undefined, onSale: sale || undefined });
  const scale = priceScale(prices);

  const res = await listProducts({
    q: q ? normalizeFa(q) : undefined, category: cat?.slug, min: min || undefined, max: max || undefined,
    onSale: sale || undefined, inStock: stock || undefined, sort, page, pageSize: 16,
  });
  const filtered = !!(q || min || max || stock || one(sp.sale) === "1" || (slug && cat) || slug === SALE_SLUG);
  const emptyText =
    slug === SALE_SLUG && !q && !min && !max && !stock
      ? "در حال حاضر محصول تخفیف‌داری وجود ندارد. به‌زودی تخفیف‌های جدید اضافه می‌شود."
      : cat && !q && !min && !max && !stock && one(sp.sale) !== "1"
        ? "هنوز محصولی در این دسته‌بندی ثبت نشده است."
        : (min || max) && !q && !stock && one(sp.sale) !== "1"
          ? "محصولی در این بازهٔ قیمت وجود ندارد. بازهٔ دیگری را امتحان کنید."
          : q || min || max || stock || one(sp.sale) === "1"
          ? "محصولی با این مشخصات پیدا نشد. فیلترها را تغییر دهید."
          : "هنوز محصولی در فروشگاه ثبت نشده است.";
  const base = slug ? `/shop/${encodeURIComponent(slug)}` : "/shop";
  const title = slug === SALE_SLUG ? "تخفیف خورده‌ها" : cat ? cat.name : q ? `نتایج جستجو برای «${q}»` : "همهٔ محصولات";
  const keep: Record<string, string> = {};
  if (q) keep.q = q; if (sort !== "newest") keep.sort = sort; if (min) keep.min = String(min); if (max) keep.max = String(max);
  if (one(sp.sale) === "1") keep.sale = "1"; if (stock) keep.stock = "1";
  const chips = [
    { href: "/shop", label: "همه", on: !slug },
    ...cats.map((c) => ({ href: `/shop/${encodeURIComponent(c.slug)}`, label: c.name, on: slug === c.slug })),
    { href: `/shop/${SALE_SLUG}`, label: "تخفیف‌خورده‌ها", on: slug === SALE_SLUG },
  ];
  const crumbs: Crumb[] = focusSearch
    ? [{ label: q ? "نتایج جستجو" : "جستجو" }]
    : slug === SALE_SLUG
      ? [{ label: "فروشگاه", href: "/shop" }, { label: "تخفیف خورده‌ها" }]
      : cat
        ? [{ label: "فروشگاه", href: "/shop" }, { label: cat.name }]
        : [{ label: "فروشگاه" }];
  return (
    <div className="v-wrap v-shop">
      <Breadcrumbs items={crumbs} />
      <h1 className="v-shoptitle">{title}</h1>
      <form className="v-sform" action={base} method="get" role="search">
        {sort !== "newest" && <input type="hidden" name="sort" value={sort} />}
        {min > 0 && <input type="hidden" name="min" value={min} />}
        {max > 0 && <input type="hidden" name="max" value={max} />}
        {one(sp.sale) === "1" && <input type="hidden" name="sale" value="1" />}
        {stock && <input type="hidden" name="stock" value="1" />}
        <LiveSearch autoFocus={focusSearch} defaultValue={q} placeholder="جستجوی محصول در فروشگاه…" />
        <button className="v-btn" type="submit">جستجو</button>
      </form>
      <CatChips items={chips} />
      <ShopToolbar base={base} q={q} sort={sort} lo={scale.lo} hi={scale.hi} step={scale.step} prices={prices} min={min} max={max} sale={one(sp.sale) === "1"} stock={stock} total={res.total} />
      {res.items.length === 0 ? (
        <div className="v-empty">
          <p>{emptyText}</p>
          {filtered && <Link href="/shop" className="v-btn ghost sm">مشاهده همه محصولات</Link>}
        </div>
      ) : (
        <div className="v-grid">{res.items.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      )}
      <VPagination page={res.page} pageCount={res.pageCount} params={keep} base={base} />
    </div>
  );
}
