import Link from "next/link";
import { AddToCart } from "./AddToCart";
import { formatNumber, isAvailable, toFa } from "@/lib/format";
import { hasPriceRange, lowestPricing, needsOptions, type ColorOpt, type DesignPrices, type SoldOut } from "@/lib/variants";

export type CardP = {
  id: number;
  slug: string;
  name: string;
  images: string[];
  price: number;
  salePrice: number | null;
  stock: number;
  isActive: boolean;
  designs: string[];
  designPrices: DesignPrices;
  colors: ColorOpt[];
  sizes: string[];
  soldOutOptions?: SoldOut | null;
};

/** variant="deal": کارت بخش «تخفیف خورده‌ها» (درصد کنار قیمت، قیمت قبل زیر آن) */
export function ProductCard({ p, variant = "default" }: { p: CardP; variant?: "default" | "deal" }) {
  const { eff, off, price: base } = lowestPricing(p);
  const from = hasPriceRange(p);
  const ok = isAvailable(p);
  const href = `/product/${encodeURIComponent(p.slug)}`;
  const deal = variant === "deal";
  return (
    <div className={`v-pc ${deal ? "deal" : ""}`}>
      <Link href={href} className="th" aria-label={p.name}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.images[0] ?? ""} alt={p.name} loading="lazy" decoding="async" width={400} height={400} />
        {!deal && off > 0 && <span className="v-off">{toFa(off)}٪</span>}
        {!ok && <span className="v-sold">ناموجود</span>}
      </Link>
      <div className="bd">
        <Link href={href}><h3>{p.name}</h3></Link>
        {deal ? (
          <div className="v-dprice">
            <span className="row">
              <span className="v-price">{from && <small style={{ marginInlineStart: 0, marginInlineEnd: 3 }}>از</small>}<b>{toFa(formatNumber(eff))}</b><small>تومان</small></span>
              {off > 0 && <span className="v-dpct">{toFa(off)}٪</span>}
            </span>
            {off > 0 && <del>{toFa(formatNumber(base))}</del>}
          </div>
        ) : (
          <div className="v-price">
            <span>{from && <small style={{ marginInlineStart: 0, marginInlineEnd: 3 }}>از</small>}<b>{toFa(formatNumber(eff))}</b><small>تومان</small></span>
            {off > 0 && <del>{toFa(formatNumber(base))}</del>}
          </div>
        )}
        <AddToCart
          product={{ id: p.id, slug: p.slug, name: p.name, price: eff, image: p.images[0] ?? "", stock: p.stock }}
          available={ok}
          needsOptions={needsOptions(p)}
          href={href}
        />
      </div>
    </div>
  );
}
