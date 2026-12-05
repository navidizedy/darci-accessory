"use client";

import { useState } from "react";
import { IconClose } from "../Icons";
import type { ColorOpt, DesignPrices, FaqItem } from "@/lib/variants";

const inp = "h-11 w-full border border-bone bg-white px-3 text-sm outline-none focus:border-ink";
const area = "w-full border border-bone bg-white p-3 text-sm leading-7 outline-none focus:border-ink";
const addBtn = "btn btn-outline btn-sm";

function RemoveBtn({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="حذف" className="flex h-11 w-11 shrink-0 items-center justify-center border border-bone bg-white text-ash hover:border-ink hover:text-ink">
      <IconClose width={14} height={14} />
    </button>
  );
}

/** کلید «ناموجود» برای هر گزینه؛ گزینه‌ی ناموجود در صفحه محصول غیرفعال نمایش داده می‌شود */
function SoldOutToggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex h-11 shrink-0 cursor-pointer select-none items-center gap-2 border px-3 text-xs ${on ? "border-red-300 bg-red-50 text-red-700" : "border-bone bg-white text-ash"}`}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4" />
      ناموجود
    </label>
  );
}

const colsHead = "hidden gap-2 text-[0.7rem] text-mist sm:grid";

type ColorRow = { name: string; hex: string; price: string; salePrice: string; soldOut: boolean };
const COLOR_GRID = "sm:grid-cols-[3.5rem_1.2fr_1fr_1fr_6.5rem_2.75rem]";

/** رنگ‌ها: نام + نمونه رنگ + قیمت اختیاری (مثل طرح‌ها) + ناموجود */
export function ColorsEditor({ initial, soldOut = [] }: { initial: ColorOpt[]; soldOut?: string[] }) {
  const [rows, setRows] = useState<ColorRow[]>(
    initial.map((c) => ({ name: c.name, hex: c.hex, price: c.price ? String(c.price) : "", salePrice: c.salePrice ? String(c.salePrice) : "", soldOut: soldOut.includes(c.name) })),
  );
  const set = (i: number, patch: Partial<ColorRow>) => setRows((p) => p.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      <input type="hidden" name="colors" value={JSON.stringify(rows)} />
      {rows.length > 0 && (
        <div className={`${colsHead} ${COLOR_GRID}`}>
          <span>رنگ</span><span>نام رنگ</span><span>قیمت این طرح (تومان)</span><span>قیمت با تخفیف (اختیاری)</span><span>موجودی</span><span />
        </div>
      )}
      {rows.map((r, i) => (
        <div key={i} className={`grid gap-2 ${COLOR_GRID}`}>
          <input type="color" value={r.hex} onChange={(e) => set(i, { hex: e.target.value })} aria-label="نمونه رنگ" className="h-11 w-14 shrink-0 cursor-pointer border border-bone bg-white p-1" />
          <input value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={30} placeholder="نام رنگ (مثلاً مشکی)" className={inp} />
          <input value={r.price} onChange={(e) => set(i, { price: e.target.value })} inputMode="numeric" maxLength={15} placeholder="خالی = قیمت محصول" className={inp} />
          <input value={r.salePrice} onChange={(e) => set(i, { salePrice: e.target.value })} inputMode="numeric" maxLength={15} placeholder="بدون تخفیف" className={inp} />
          <SoldOutToggle on={r.soldOut} onChange={(v) => set(i, { soldOut: v })} />
          <RemoveBtn onClick={() => setRows((p) => p.filter((_, k) => k !== i))} />
        </div>
      ))}
      <button type="button" className={addBtn} onClick={() => setRows((p) => [...p, { name: "", hex: "#111111", price: "", salePrice: "", soldOut: false }])}>+ افزودن رنگ</button>
    </div>
  );
}

type DesignRow = { name: string; price: string; salePrice: string; soldOut: boolean };
const DESIGN_GRID = "sm:grid-cols-[1.4fr_1fr_1fr_6.5rem_2.75rem]";

/** طرح‌ها: نام + قیمت اختیاری (اگر خالی باشد قیمت خود محصول اعمال می‌شود) + ناموجود */
export function DesignsEditor({ designs, prices, soldOut = [] }: { designs: string[]; prices: DesignPrices; soldOut?: string[] }) {
  const [rows, setRows] = useState<DesignRow[]>(
    designs.map((d) => ({ name: d, price: prices[d]?.price ? String(prices[d].price) : "", salePrice: prices[d]?.salePrice ? String(prices[d].salePrice) : "", soldOut: soldOut.includes(d) })),
  );
  const set = (i: number, patch: Partial<DesignRow>) => setRows((p) => p.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      <input type="hidden" name="designs" value={JSON.stringify(rows)} />
      {rows.length > 0 && (
        <div className={`${colsHead} ${DESIGN_GRID}`}>
          <span>نام طرح</span><span>قیمت این طرح (تومان)</span><span>قیمت با تخفیف (اختیاری)</span><span>موجودی</span><span />
        </div>
      )}
      {rows.map((r, i) => (
        <div key={i} className={`grid gap-2 ${DESIGN_GRID}`}>
          <input value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={40} placeholder="نام طرح" className={inp} />
          <input value={r.price} onChange={(e) => set(i, { price: e.target.value })} inputMode="numeric" maxLength={15} placeholder="خالی = قیمت محصول" className={inp} />
          <input value={r.salePrice} onChange={(e) => set(i, { salePrice: e.target.value })} inputMode="numeric" maxLength={15} placeholder="بدون تخفیف" className={inp} />
          <SoldOutToggle on={r.soldOut} onChange={(v) => set(i, { soldOut: v })} />
          <RemoveBtn onClick={() => setRows((p) => p.filter((_, k) => k !== i))} />
        </div>
      ))}
      <button type="button" className={addBtn} onClick={() => setRows((p) => [...p, { name: "", price: "", salePrice: "", soldOut: false }])}>+ افزودن طرح</button>
    </div>
  );
}

type SizeRow = { name: string; soldOut: boolean };

/** سایزها: نام + ناموجود */
export function SizesEditor({ sizes, soldOut = [] }: { sizes: string[]; soldOut?: string[] }) {
  const [rows, setRows] = useState<SizeRow[]>(sizes.map((n) => ({ name: n, soldOut: soldOut.includes(n) })));
  const set = (i: number, patch: Partial<SizeRow>) => setRows((p) => p.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      <input type="hidden" name="sizes" value={JSON.stringify(rows)} />
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_6.5rem_2.75rem] gap-2 sm:max-w-xl">
          <input value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={30} placeholder="سایز (مثلاً ۴۰ یا L)" className={inp} />
          <SoldOutToggle on={r.soldOut} onChange={(v) => set(i, { soldOut: v })} />
          <RemoveBtn onClick={() => setRows((p) => p.filter((_, k) => k !== i))} />
        </div>
      ))}
      <button type="button" className={addBtn} onClick={() => setRows((p) => [...p, { name: "", soldOut: false }])}>+ افزودن سایز</button>
    </div>
  );
}

/** پرسش‌های متداول؛ اگر هیچ ردیفی ثبت نشود، تب پرسش‌های متداول در صفحه محصول نمایش داده نمی‌شود */
export function FaqEditor({ initial }: { initial: FaqItem[] }) {
  const [rows, setRows] = useState<FaqItem[]>(initial);
  const set = (i: number, patch: Partial<FaqItem>) => setRows((p) => p.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-4">
      <input type="hidden" name="faq" value={JSON.stringify(rows)} />
      {rows.map((r, i) => (
        <div key={i} className="space-y-2 border border-bone p-3">
          <div className="flex gap-2">
            <input value={r.q} onChange={(e) => set(i, { q: e.target.value })} maxLength={200} placeholder="پرسش" className={inp} />
            <RemoveBtn onClick={() => setRows((p) => p.filter((_, k) => k !== i))} />
          </div>
          <textarea value={r.a} onChange={(e) => set(i, { a: e.target.value })} rows={3} maxLength={2000} placeholder="پاسخ" className={area} />
        </div>
      ))}
      <button type="button" className={addBtn} onClick={() => setRows((p) => [...p, { q: "", a: "" }])}>+ افزودن پرسش</button>
    </div>
  );
}
