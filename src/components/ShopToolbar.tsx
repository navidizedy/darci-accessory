/* eslint-disable react-hooks/refs -- هندلرهای رویداد (pointer/keyboard) فقط هنگام رویداد از ref می‌خوانند، نه حین رندر؛ هشدار کامپایلر ری‌اکت در اینجا کاذب است */
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toEn, toFa } from "@/lib/format";
import { SORT_OPTIONS } from "@/lib/shop-sorts";

type Props = {
  base: string; q: string; sort: string; lo: number; hi: number; step: number; prices: number[]; min: number; max: number;
  sale: boolean; stock: boolean; total: number;
};

const BARS = 28;
const MOBILE_MQ = "(max-width: 760px)";
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** عدد با جداکنندهٔ انگلیسی و ارقام فارسی، مثل «۱,۰۵۰,۰۰۰» */
const money = (n: number) => toFa(Math.round(n).toLocaleString("en-US"));
const digitsOf = (s: string) => toEn(s).replace(/\D/g, "");

export function ShopToolbar({ base, q, sort, lo, hi, step: STEP, prices, min, max, sale, stock, total }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const initial = () => {
    const a = min ? clamp(min, lo, hi) : lo, b = max ? clamp(max, lo, hi) : hi;
    return a <= b ? { a, b } : { a: b, b: a };
  };
  const [val, setVal] = useState(initial);
  const [txt, setTxt] = useState<{ a?: string; b?: string }>({});
  const sortWrap = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const pnl = useRef<HTMLDivElement>(null);
  const knobA = useRef<HTMLDivElement>(null);
  const live = useRef(val);
  // آخرین مقدار برای هندلرهای رویداد (به‌روزرسانی در Effect، نه حین رندر)
  useEffect(() => {
    live.current = val;
  });
  const dragging = useRef<"a" | "b" | null>(null);
  const a = val.a, b = val.b;
  const active = (min && min > lo) || (max && max < hi);

  /* ---- مقیاس اسلایدر ----
     وقتی فاصلهٔ ارزان‌ترین و گران‌ترین محصول زیاد است مقیاس لگاریتمی می‌شود
     تا محصولات ارزان (که معمولاً بیشترند) در گوشهٔ اسلایدر فشرده نشوند. */
  const C = STEP;
  const LOG = (hi + C) / (lo + C) > 8;
  const toPos = (v: number) => LOG ? (Math.log(v + C) - Math.log(lo + C)) / (Math.log(hi + C) - Math.log(lo + C)) : (v - lo) / Math.max(hi - lo, 1);
  const toVal = (p: number) => LOG ? Math.exp(Math.log(lo + C) + p * (Math.log(hi + C) - Math.log(lo + C))) - C : lo + p * (hi - lo);
  // گام دینامیک: در قیمت‌های بالا گام درشت‌تر تا اعداد گرد بمانند
  const stepAt = (v: number) => v >= 20_000_000 ? Math.max(STEP, 500_000) : v >= 5_000_000 ? Math.max(STEP, 100_000) : v >= 1_000_000 ? Math.max(STEP, 50_000) : STEP;
  const snap = (v: number) => {
    const s = stepAt(v);
    if (v >= hi - s / 2) return hi; // دو سر ریل همیشه دقیقاً به مرزها می‌رسند
    if (v <= lo + s / 2) return lo;
    return clamp(Math.round(v / s) * s, lo, hi);
  };
  const pct = (v: number) => toPos(v) * 100;

  /* ---- هیستوگرام توزیع قیمت (میله‌های داخل بازه پررنگ‌اند) ---- */
  const histo = useMemo(() => {
    if (!prices.length) return [] as number[];
    const counts = new Array(BARS).fill(0);
    for (const p of prices) {
      const pos = (LOG ? (Math.log(clamp(p, lo, hi) + C) - Math.log(lo + C)) / (Math.log(hi + C) - Math.log(lo + C)) : (clamp(p, lo, hi) - lo) / Math.max(hi - lo, 1));
      counts[clamp(Math.floor(pos * BARS), 0, BARS - 1)]++;
    }
    const peak = Math.max(...counts) || 1;
    return counts.map((c: number) => (c ? Math.max(8, (c / peak) * 100) : 3));
  }, [prices, lo, hi, C, LOG]);

  // شمارش آنی نتایج: بدون درخواست به سرور و بدون حالت «در حال بررسی»
  const count = useMemo(() => {
    let n = 0;
    for (const p of prices) if (p >= a && p <= b) n++;
    return n;
  }, [prices, a, b]);

  // exact: عدد تایپ‌شده همان‌طور که هست می‌ماند (فقط به مرزها محدود می‌شود)
  const set = (k: "a" | "b", v: number, exact = false) => {
    const nv = exact ? clamp(Math.round(v), lo, hi) : snap(v);
    setVal((cur) => (k === "a" ? { ...cur, a: Math.min(nv, cur.b) } : { ...cur, b: Math.max(nv, cur.a) }));
    setTxt({});
  };

  const toggleOpen = () => {
    if (!open) { setVal(initial()); setTxt({}); }
    setOpen((o) => !o);
  };
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const mobile = window.matchMedia(MOBILE_MQ).matches;
    if (mobile) document.documentElement.classList.add("pf-lock");
    const t = setTimeout(() => knobA.current?.focus({ preventScroll: true }), 30);
    return () => { clearTimeout(t); document.documentElement.classList.remove("pf-lock"); };
  }, [open]);

  // روی دسکتاپ پنل نباید از لبهٔ صفحه بیرون بزند
  useLayoutEffect(() => {
    const el = pnl.current;
    if (!open || !el) return;
    el.style.translate = "";
    if (window.matchMedia(MOBILE_MQ).matches) return;
    const r = el.getBoundingClientRect(), pad = 12;
    let dx = 0;
    if (r.left < pad) dx = pad - r.left; else if (r.right > window.innerWidth - pad) dx = window.innerWidth - pad - r.right;
    if (dx) el.style.translate = `${dx}px 0`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => { if (!window.matchMedia(MOBILE_MQ).matches && !wrap.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", h);
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("pointerdown", h); document.removeEventListener("keydown", k); };
  }, [open]);

  useEffect(() => {
    if (!sortOpen) return;
    const h = (e: MouseEvent) => { if (!sortWrap.current?.contains(e.target as Node)) setSortOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setSortOpen(false); };
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [sortOpen]);

  const go = (o: { a?: number; b?: number; sale?: boolean; stock?: boolean; sort?: string } = {}) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    const so = o.sort ?? sort;
    if (so && so !== "newest") sp.set("sort", so);
    const lowV = o.a ?? a, highV = o.b ?? b;
    if (lowV > lo) sp.set("min", String(lowV));
    if (highV < hi) sp.set("max", String(highV));
    if (o.sale ?? sale) sp.set("sale", "1");
    if (o.stock ?? stock) sp.set("stock", "1");
    const s = sp.toString();
    router.push(s ? `${base}?${s}` : base);
  };

  /* ---- کشیدن دستگیره (ماوس و لمس) ---- */
  const fromPointer = (x: number) => {
    const r = rail.current!.getBoundingClientRect(); // راست‌چین: کمترین قیمت سمت راست است
    return toVal(clamp((r.right - x) / r.width, 0, 1));
  };
  const startDrag = (which: "a" | "b") => (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragging.current = which;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
  };
  const moveDrag = (which: "a" | "b") => (e: React.PointerEvent) => { if (dragging.current === which) set(which, fromPointer(e.clientX)); };
  const endDrag = () => { dragging.current = null; };
  // کلیک روی ریل: نزدیک‌ترین دستگیره به آنجا می‌رود
  const railDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest(".knob")) return;
    const v = fromPointer(e.clientX);
    const k = Math.abs(v - live.current.a) <= Math.abs(v - live.current.b) ? "a" : "b";
    set(k, v);
    dragging.current = k;
    const knob = e.currentTarget.querySelector<HTMLDivElement>(k === "a" ? '[data-k="a"]' : '[data-k="b"]');
    knob?.setPointerCapture(e.pointerId);
    knob?.focus();
  };
  // صفحه‌کلید: در راست‌چین فلش چپ یعنی قیمت بیشتر
  const key = (which: "a" | "b") => (e: React.KeyboardEvent) => {
    const cur = live.current[which];
    const up = stepAt(cur), dn = stepAt(Math.max(lo, cur - 1));
    const m: Record<string, number> = { ArrowLeft: up, ArrowUp: up, ArrowRight: -dn, ArrowDown: -dn, PageUp: up * 10, PageDown: -dn * 10 };
    if (e.key in m) { e.preventDefault(); set(which, cur + m[e.key]); }
    else if (e.key === "Home") { e.preventDefault(); set(which, lo); }
    else if (e.key === "End") { e.preventDefault(); set(which, hi); }
  };
  const short = (v: number) => {
    const f = (n: number) => toFa(String(Math.round(n * 10) / 10).replace(".", "٫"));
    return v >= 1_000_000 ? `${f(v / 1_000_000)} میلیون` : v >= 1000 ? `${f(v / 1000)} هزار` : toFa(v);
  };
  const label = active
    ? `${money(min || lo)} تا ${money(max || hi)}`
    : "بازهٔ قیمت";
  const inputProps = (k: "a" | "b") => ({
    inputMode: "numeric" as const,
    value: txt[k] ?? money(val[k]),
    onFocus: (e: React.FocusEvent<HTMLInputElement>) => { const el = e.currentTarget; setTimeout(() => el.select(), 0); },
    // هنگام تایپ جداکننده می‌گیرد، با خروج یا Enter اعمال می‌شود
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => { const d = digitsOf(e.target.value); setTxt((t) => ({ ...t, [k]: d ? money(+d) : "" })); },
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => { const d = digitsOf(e.target.value); set(k, d ? +d : k === "a" ? lo : hi, true); },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") e.currentTarget.blur(); },
  });

  return (
    <div className="v-tb">
      <span className="v-count">{toFa(total)} محصول</span>
      <div className="v-filters">
        <div className={`v-fsel ${sortOpen ? "open" : ""}`} ref={sortWrap}>
          <button type="button" className="v-fsel-btn" onClick={() => setSortOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={sortOpen} aria-label="مرتب‌سازی">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            <span>{SORT_OPTIONS.find(([k]) => k === sort)?.[1] ?? SORT_OPTIONS[0][1]}</span>
            <svg className="car" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          {sortOpen && (
            <ul className="v-fsel-list" role="listbox" aria-label="مرتب‌سازی">
              {SORT_OPTIONS.map(([k, l]) => (
                <li key={k} role="option" aria-selected={k === sort}>
                  <button type="button" className={k === sort ? "on" : ""} onClick={() => { setSortOpen(false); if (k !== sort) go({ sort: k }); }}>
                    {l}
                    {k === sort && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {hi > lo && (
          <div className="v-pf" ref={wrap}>
            <button type="button" className={`v-pft ${active ? "on" : ""}`} onClick={toggleOpen} aria-haspopup="dialog" aria-expanded={open}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>
              <span>{label}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {open && <div className="v-pf-back" onClick={close} />}
            {open && (
              <div className="pnl" role="dialog" aria-label="بازهٔ قیمت" ref={pnl}>
                <div className="grab" aria-hidden="true" />
                <div className="hd">
                  <b>بازهٔ قیمت</b><small>به تومان</small>
                  <button type="button" className="x" onClick={close} aria-label="بستن">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
                <div className="histo" aria-hidden="true">
                  {histo.map((h, i) => (
                    <i key={i} className={toVal((i + 1) / BARS) > a && toVal(i / BARS) <= b ? "in" : ""} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <div className="rail" ref={rail} onPointerDown={railDown}>
                  <div className="fill" style={{ right: `${pct(a)}%`, width: `${Math.max(0, pct(b) - pct(a))}%` }} />
                  <div className="knob" data-k="a" ref={knobA} role="slider" tabIndex={0} aria-label="حداقل قیمت" aria-valuemin={lo} aria-valuemax={hi} aria-valuenow={a} aria-valuetext={`${money(a)} تومان`}
                    style={{ right: `${pct(a)}%`, zIndex: a > hi - (hi - lo) * 0.1 ? 3 : 2 }} onPointerDown={startDrag("a")} onPointerMove={moveDrag("a")} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={key("a")} />
                  <div className="knob" data-k="b" role="slider" tabIndex={0} aria-label="حداکثر قیمت" aria-valuemin={lo} aria-valuemax={hi} aria-valuenow={b} aria-valuetext={`${money(b)} تومان`}
                    style={{ right: `${pct(b)}%`, zIndex: 2 }} onPointerDown={startDrag("b")} onPointerMove={moveDrag("b")} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={key("b")} />
                </div>
                <div className="lims" aria-hidden="true"><span>{short(lo)}</span><span>{short(hi)}</span></div>
                <div className="vals">
                  <label>
                    <span>از</span>
                    <input aria-label="حداقل قیمت" {...inputProps("a")} />
                    <em>تومان</em>
                  </label>
                  <label>
                    <span>تا</span>
                    <input aria-label="حداکثر قیمت" {...inputProps("b")} />
                    <em>تومان</em>
                  </label>
                </div>
                <div className="ft">
                  <button type="button" className="v-btn sm apply" disabled={!count} onClick={() => { close(); go(); }}>
                    {count ? `نمایش ${toFa(count)} محصول` : "محصولی در این بازه نیست"}
                  </button>
                  <button type="button" className="clr" onClick={() => { setVal({ a: lo, b: hi }); setTxt({}); close(); if (active) go({ a: lo, b: hi }); }}>حذف فیلتر قیمت</button>
                </div>
              </div>
            )}
          </div>
        )}

        <button type="button" role="switch" aria-checked={sale} className={`v-tgl ${sale ? "on" : ""}`} onClick={() => go({ sale: !sale })}>
          <i aria-hidden="true" />تخفیف‌دار
        </button>
        <button type="button" role="switch" aria-checked={stock} className={`v-tgl ${stock ? "on" : ""}`} onClick={() => go({ stock: !stock })}>
          <i aria-hidden="true" />فقط موجود
        </button>
      </div>
    </div>
  );
}
