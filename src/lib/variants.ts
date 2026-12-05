/** گزینه‌های محصول: رنگ (با قیمت اختیاری)، طرح (با قیمت اختیاری)، سایز و پرسش‌های متداول */
export type ColorOpt = { name: string; hex: string; price?: number; salePrice?: number | null };
export type DesignPrice = { price: number; salePrice: number | null };
export type DesignPrices = Record<string, DesignPrice>;
export type FaqItem = { q: string; a: string };

/** گزینه‌هایی که مدیر ناموجود کرده است (نام گزینه‌ها به‌تفکیک رنگ، طرح و سایز) */
export type SoldOut = { colors: string[]; designs: string[]; sizes: string[] };
export type OptionKind = keyof SoldOut;
export const NO_SOLD_OUT: SoldOut = { colors: [], designs: [], sizes: [] };

type PriceBase = { price: number; salePrice: number | null };
type OptionsBase = {
  designs: string[];
  colors: ColorOpt[] | null;
  sizes: string[] | null;
  soldOutOptions?: SoldOut | null;
};
type WithDesigns = PriceBase & OptionsBase & { designPrices: DesignPrices | null };

export type Pricing = { price: number; eff: number; off: number };

function calc(price: number, salePrice: number | null): Pricing {
  const eff = salePrice && salePrice > 0 && salePrice < price ? salePrice : price;
  return { price, eff, off: eff < price ? Math.round(((price - eff) / price) * 100) : 0 };
}

/** آیا این گزینه توسط مدیر ناموجود شده است؟ */
export function isOptionSoldOut(p: { soldOutOptions?: SoldOut | null }, kind: OptionKind, name: string): boolean {
  return !!p.soldOutOptions?.[kind]?.includes(name);
}

/** آیا یکی از گروه‌های گزینه (رنگ، طرح یا سایز) کاملاً ناموجود شده است؟ در این صورت کل محصول ناموجود است. */
export function optionsExhausted(p: OptionsBase): boolean {
  const so = p.soldOutOptions;
  if (!so) return false;
  const groups: [string[], string[]][] = [
    [(p.colors ?? []).map((c) => c.name), so.colors ?? []],
    [p.designs ?? [], so.designs ?? []],
    [p.sizes ?? [], so.sizes ?? []],
  ];
  return groups.some(([all, off]) => all.length > 0 && all.every((n) => off.includes(n)));
}

/**
 * قیمت یک ترکیب مشخص. اولویت: قیمت اختصاصی رنگ ← قیمت اختصاصی طرح ← قیمت خود محصول.
 */
export function pricingFor(p: WithDesigns, design: string, color = ""): Pricing {
  const c = color ? p.colors?.find((x) => x.name === color) : undefined;
  if (c && c.price && c.price > 0) return calc(c.price, c.salePrice ?? null);
  const d = design ? p.designPrices?.[design] : undefined;
  if (d && d.price > 0) return calc(d.price, d.salePrice);
  return calc(p.price, p.salePrice);
}

/** گزینه‌های قابل خرید؛ اگر همه ناموجود باشند همه‌ی گزینه‌ها (برای نمایش قیمت) برگردانده می‌شود */
function liveNames(all: string[], kind: OptionKind, p: OptionsBase): string[] {
  const live = all.filter((n) => !isOptionSoldOut(p, kind, n));
  return live.length ? live : all;
}

function allPricings(p: WithDesigns): Pricing[] {
  const ds = liveNames(p.designs, "designs", p);
  const cs = liveNames((p.colors ?? []).map((c) => c.name), "colors", p);
  const out: Pricing[] = [];
  for (const d of ds.length ? ds : [""]) for (const c of cs.length ? cs : [""]) out.push(pricingFor(p, d, c));
  return out;
}

/** ارزان‌ترین حالت قابل خرید (برای نمایش «از … تومان» روی کارت) */
export function lowestPricing(p: WithDesigns): Pricing {
  return allPricings(p).reduce((a, b) => (b.eff < a.eff ? b : a));
}

/** بازه‌ی قیمت بین ترکیب‌های قابل خرید؛ اگر قیمت‌ها یکسان باشند null */
export function priceRange(p: WithDesigns): { min: number; max: number } | null {
  const all = allPricings(p).map((x) => x.eff);
  const min = Math.min(...all);
  const max = Math.max(...all);
  return min === max ? null : { min, max };
}

/** آیا قیمت بین گزینه‌ها متفاوت است؟ */
export function hasPriceRange(p: WithDesigns): boolean {
  return priceRange(p) !== null;
}

export function needsOptions(p: { designs: string[]; colors: ColorOpt[] | null; sizes: string[] | null }): boolean {
  return p.designs.length > 0 || (p.colors?.length ?? 0) > 0 || (p.sizes?.length ?? 0) > 0;
}
