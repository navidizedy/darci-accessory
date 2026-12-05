"use client";

import { useState } from "react";
import { useShop } from "./CartProvider";
import { WishlistButton } from "./WishlistButton";
import { IconChevron, IconReturn, IconShield, IconTruck } from "./Icons";
import { NotifyMe } from "./NotifyMe";
import { formatNumber, toFa } from "@/lib/format";
import { isOptionSoldOut, lowestPricing, pricingFor, type ColorOpt, type DesignPrices, type SoldOut } from "@/lib/variants";

type P = {
  id: number; slug: string; name: string; images: string[]; shortLines: string[];
  designs: string[]; colors: ColorOpt[]; sizes: string[];
  /** قیمت پایه‌ی محصول و قیمت اختصاصی طرح‌ها (رنگ‌ها قیمتشان را در colors دارند) */
  price: number; salePrice: number | null; designPrices: DesignPrices;
  /** گزینه‌های ناموجود؛ در صفحه غیرفعال نمایش داده می‌شوند */
  soldOut: SoldOut;
  /** بازه‌ی قیمت؛ فقط وقتی گزینه‌ها قیمت‌های متفاوت دارند */
  range: { min: number; max: number } | null;
  stock: number; available: boolean;
  wished: boolean; loggedIn: boolean; defaultPhone: string; notifyRequested?: boolean;
};

export function ProductTop({ p }: { p: P }) {
  const { add } = useShop();
  const [img, setImg] = useState(0);
  const [design, setDesign] = useState("");
  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  const [qty, setQty] = useState(1);
  const [warn, setWarn] = useState(false);
  const n = p.images.length;
  const go = (k: number) => setImg(((k % n) + n) % n);
  const max = Math.min(Math.max(p.stock, 1), 99);

  const src = { price: p.price, salePrice: p.salePrice, designs: p.designs, designPrices: p.designPrices, colors: p.colors, sizes: p.sizes, soldOutOptions: p.soldOut };
  const off = (kind: keyof SoldOut, name: string) => isOptionSoldOut(src, kind, name);
  const missing = [
    p.colors.length > 0 && !color && { id: "v-colors", label: "رنگ" },
    p.designs.length > 0 && !design && { id: "v-designs", label: "طرح" },
    p.sizes.length > 0 && !size && { id: "v-sizes", label: "سایز" },
  ].filter((x): x is { id: string; label: string } => !!x);

  // قیمت نمایشی: وقتی گزینه‌های مؤثر در قیمت انتخاب شده باشند قیمت همان ترکیب، وگرنه ارزان‌ترین حالت (یا بازه‌ی قیمت)
  const priceByDesign = p.designs.some((d) => (p.designPrices[d]?.price ?? 0) > 0);
  const priceByColor = p.colors.some((c) => (c.price ?? 0) > 0);
  const ready = (!priceByDesign || !!design) && (!priceByColor || !!color);
  const shown = ready ? pricingFor(src, design, color) : lowestPricing(src);
  const showRange = !ready && p.range;

  const buy = () => {
    if (missing.length) {
      setWarn(true);
      document.getElementById(missing[0].id)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    add({ id: p.id, slug: p.slug, name: p.name, price: shown.eff, image: p.images[0] ?? "", stock: p.stock, design, color, size }, qty);
  };

  return (
    <div className="v-pd">
      <div className="v-gal">
        <div className="main">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.images[img] ?? ""} alt={p.name} fetchPriority="high" />
          {n > 1 && (
            <>
              <button className="v-snav p" onClick={() => go(img - 1)} aria-label="قبلی"><IconChevron width={16} height={16} style={{ transform: "rotate(-90deg)" }} /></button>
              <button className="v-snav n" onClick={() => go(img + 1)} aria-label="بعدی"><IconChevron width={16} height={16} style={{ transform: "rotate(90deg)" }} /></button>
            </>
          )}
        </div>
        {n > 1 && (
          <div className="v-thumbs">
            {p.images.map((s, k) => (
              <button key={s + k} aria-current={k === img} aria-label={`تصویر ${k + 1}`} onClick={() => setImg(k)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <h1>{p.name}</h1>
        {p.shortLines.length > 0 && <div className="v-short"><ul>{p.shortLines.map((l, i) => <li key={i}>{l}</li>)}</ul></div>}

        {p.available && p.colors.length > 0 && (
          <div className="v-designs" id="v-colors">
            <p>رنگ: <span>{color || "انتخاب کنید"}</span>{!color && <em>انتخاب الزامی است</em>}</p>
            <div className="v-dopts" role="radiogroup" aria-label="رنگ">
              {p.colors.map((c) => {
                const out = off("colors", c.name);
                const label = out ? `${c.name} (ناموجود)` : c.name;
                return (
                  <button key={c.name} type="button" role="radio" aria-checked={color === c.name} aria-label={label} title={label} disabled={out}
                    className={`v-sw ${color === c.name ? "on" : ""} ${out ? "off" : ""}`} onClick={() => { setColor(c.name); setWarn(false); }}>
                    <i style={{ background: c.hex }} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {p.available && p.designs.length > 0 && (
          <div className="v-designs" id="v-designs">
            <p>طرح: <span>{design || "انتخاب کنید"}</span>{!design && <em>انتخاب الزامی است</em>}</p>
            <div className="v-dopts" role="radiogroup" aria-label="طرح">
              {p.designs.map((d) => {
                const out = off("designs", d);
                return (
                  <button key={d} type="button" role="radio" aria-checked={design === d} disabled={out} className={`v-dopt ${design === d ? "on" : ""} ${out ? "off" : ""}`} onClick={() => { setDesign(d); setWarn(false); }}>
                    {d}
                    {out ? <small>ناموجود</small> : priceByDesign && p.range && <small>{toFa(formatNumber(pricingFor(src, d, color).eff))} تومان</small>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {p.available && p.sizes.length > 0 && (
          <div className="v-designs" id="v-sizes">
            <p>سایز: <span>{size || "انتخاب کنید"}</span>{!size && <em>انتخاب الزامی است</em>}</p>
            <div className="v-dopts" role="radiogroup" aria-label="سایز">
              {p.sizes.map((z) => {
                const out = off("sizes", z);
                return (
                  <button key={z} type="button" role="radio" aria-checked={size === z} disabled={out} className={`v-dopt ${size === z ? "on" : ""} ${out ? "off" : ""}`} onClick={() => { setSize(z); setWarn(false); }}>
                    {z}
                    {out && <small>ناموجود</small>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {p.available && warn && missing.length > 0 && <p className="v-err" role="alert" style={{ marginTop: -6, marginBottom: 12 }}>لطفاً پیش از افزودن به سبد، {missing.map((m) => m.label).join("، ")} را انتخاب کنید.</p>}

        <div className="v-bigprice">
          {showRange && p.range ? (
            <b>{toFa(formatNumber(p.range.min))} – {toFa(formatNumber(p.range.max))}</b>
          ) : (
            <b>{toFa(formatNumber(shown.eff))}</b>
          )}
          <small>تومان</small>
          {!showRange && shown.off > 0 && <><del>{toFa(formatNumber(shown.price))}</del><span className="pc">{toFa(shown.off)}٪ تخفیف</span></>}
        </div>


        {p.available ? (
          <div className="v-buy">
            <div className="v-qty" aria-label="تعداد">
              <button type="button" onClick={() => setQty((q) => Math.min(max, q + 1))} aria-label="افزایش">+</button>
              <span>{toFa(qty)}</span>
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="کاهش">−</button>
            </div>
            <button className="v-btn" style={{ flex: 1 }} onClick={buy}>افزودن به سبد خرید</button>
          </div>
        ) : (
          <NotifyMe productId={p.id} defaultPhone={p.defaultPhone} alreadyRequested={p.notifyRequested} />
        )}
        {p.available && p.stock <= 5 && <p className="v-msg bad">تنها {toFa(p.stock)} عدد در انبار باقی مانده است.</p>}

        <WishlistButton productId={p.id} initial={p.wished} loggedIn={p.loggedIn} />

        <div className="v-trust">
          <div><IconTruck width={22} height={22} />ارسال به سراسر ایران</div>
          <div><IconShield width={22} height={22} />ضمانت اصالت کالا</div>
          <div><IconReturn width={22} height={22} />مرجوعی تا ۴۸ ساعت</div>
        </div>
      </div>

      {p.available && (
        <div className="v-buybar">
          <b>{showRange && p.range ? `از ${toFa(formatNumber(p.range.min))}` : toFa(formatNumber(shown.eff))} <small style={{ fontWeight: 400, fontSize: 11 }}>تومان</small></b>
          <button className="v-btn sm" style={{ flex: 1, maxWidth: 220 }} onClick={buy}>افزودن به سبد</button>
        </div>
      )}
    </div>
  );
}
