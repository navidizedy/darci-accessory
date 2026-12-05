"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { IconSearch } from "./Icons";
import { formatNumber, toFa } from "@/lib/format";

type R = { id: number; slug: string; name: string; image: string; price: number; category: string | null };

export function LiveSearch({ name = "q", defaultValue = "", autoFocus = false, placeholder = "جستجوی محصول…" }: { name?: string; defaultValue?: string; autoFocus?: boolean; placeholder?: string }) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState(defaultValue);
  const [items, setItems] = useState<R[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const ctrl = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const el = input.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [autoFocus]);

  useEffect(() => {
    const term = q.trim();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (term.length < 2) { setItems([]); setOpen(false); return; }
    const t = setTimeout(() => {
      ctrl.current?.abort();
      ctrl.current = new AbortController();
      fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.current.signal })
        .then((r) => r.json())
        .then((d: R[]) => { setItems(Array.isArray(d) ? d : []); setOpen(true); setActive(-1); })
        .catch(() => {});
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", h);
    return () => document.removeEventListener("click", h);
  }, []);

  return (
    <div className="v-ls" ref={box}>
      <input
        className="v-in" name={name} ref={input} value={q} maxLength={60} autoComplete="off"
        placeholder={placeholder} aria-label="جستجو" role="combobox" aria-autocomplete="list" aria-controls={listId} aria-expanded={open}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => items.length && setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !items.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % items.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + items.length) % items.length); }
          else if (e.key === "Enter" && active > -1) { e.preventDefault(); router.push(`/product/${encodeURIComponent(items[active].slug)}`); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      <IconSearch width={18} height={18} />
      {open && (
        <div className="v-ls-box" role="listbox" id={listId}>
          {items.length === 0 ? (
            <div className="v-empty" style={{ padding: 18 }}>نتیجه‌ای برای «{q}» پیدا نشد</div>
          ) : (
            items.map((it, i) => (
              <Link key={it.id} href={`/product/${encodeURIComponent(it.slug)}`} className={i === active ? "on" : ""} role="option" aria-selected={i === active}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.image} alt="" />
                <span>{it.name}<br /><small>{toFa(formatNumber(it.price))} تومان</small></span>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}
