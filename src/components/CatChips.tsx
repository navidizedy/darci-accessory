"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type Chip = { href: string; label: string; on: boolean };

/** ردیف دسته‌بندی‌ها (چیپ) با فلش‌های کناری روی دسکتاپ */
export function CatChips({ items }: { items: Chip[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const sync = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const x = Math.abs(el.scrollLeft);
    const max = el.scrollWidth - el.clientWidth;
    setEdge({ start: x < 4 || max <= 4, end: x > max - 4 || max <= 4 });
  }, []);
  useEffect(() => {
    sync();
    ref.current?.querySelector<HTMLElement>(".on")?.scrollIntoView({ inline: "center", block: "nearest" });
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [sync]);
  const go = (d: 1 | -1) => ref.current?.scrollBy({ left: -d * ref.current.clientWidth * 0.7, behavior: "smooth" });
  return (
    <div className="v-cc">
      <button type="button" className="v-ccn" hidden={edge.start} onClick={() => go(-1)} aria-label="دسته‌بندی‌های قبلی">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
      </button>
      <div className="v-chips" ref={ref} onScroll={sync}>
        {items.map((c) => <Link key={c.href} href={c.href} className={`v-chip ${c.on ? "on" : ""}`}>{c.label}</Link>)}
      </div>
      <button type="button" className="v-ccn n" hidden={edge.end} onClick={() => go(1)} aria-label="دسته‌بندی‌های بعدی">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="m15 6-6 6 6 6" /></svg>
      </button>
    </div>
  );
}
