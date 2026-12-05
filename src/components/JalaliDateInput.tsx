"use client";

import { useEffect, useRef, useState } from "react";
import {
  JALALI_MONTHS,
  JALALI_WEEKDAYS,
  isoToJalali,
  jalaliFirstWeekday,
  jalaliMonthLength,
  jalaliText,
  jalaliTextToIso,
  jalaliToIso,
  toJalali,
} from "@/lib/jalali";
import { toFa } from "@/lib/format";
import { tehranParts } from "@/lib/tz";

const faText = (iso: string) => {
  const j = isoToJalali(iso);
  return j ? toFa(jalaliText(j)) : "";
};

/**
 * ورودی تاریخ شمسی با تقویم کشویی.
 * مقدار ارسالی فرم (name) همچنان تاریخ میلادی با قالب YYYY-MM-DD است تا سمت سرور تغییری نکند؛
 * کاربر فقط تاریخ شمسی (مثلاً ۱۴۰۵/۰۹/۱۰) را می‌بیند و وارد می‌کند.
 */
export function JalaliDateInput({
  name,
  defaultValue = "",
  className = "",
  placeholder = "۱۴۰۵/۰۱/۰۱",
}: {
  name: string;
  defaultValue?: string;
  className?: string;
  placeholder?: string;
}) {
  const [iso, setIso] = useState(defaultValue);
  const [text, setText] = useState(faText(defaultValue));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => isoToJalali(defaultValue) ?? todayJ());
  const wrap = useRef<HTMLDivElement>(null);
  const hidden = useRef<HTMLInputElement>(null);

  // ریست شدن فرم (مثلاً پس از ثبت موفق) مقدار را به حالت اولیه برمی‌گرداند
  useEffect(() => {
    const form = hidden.current?.form;
    if (!form) return;
    const onReset = () => {
      setIso(defaultValue);
      setText(faText(defaultValue));
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [defaultValue]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const pick = (jy: number, jm: number, jd: number) => {
    const v = jalaliToIso(jy, jm, jd);
    setIso(v);
    setText(faText(v));
    setOpen(false);
  };

  const onType = (v: string) => {
    setText(v);
    if (!v.trim()) {
      setIso("");
      return;
    }
    const next = jalaliTextToIso(v);
    // تا کامل و معتبر نشده مقدار ارسالی خالی می‌ماند (سمت سرور خطا می‌دهد)
    setIso(next ?? "invalid");
    const j = next ? isoToJalali(next) : null;
    if (j) setView(j);
  };

  const onBlur = () => {
    if (iso && iso !== "invalid") setText(faText(iso));
  };

  const shift = (d: number) =>
    setView((v) => {
      const m = v.jm - 1 + d;
      return { jy: v.jy + Math.floor(m / 12), jm: ((m % 12) + 12) % 12 + 1, jd: 1 };
    });

  const len = jalaliMonthLength(view.jy, view.jm);
  const offset = jalaliFirstWeekday(view.jy, view.jm);
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: len }, (_, i) => i + 1)];
  const sel = isoToJalali(iso);
  const today = todayJ();

  return (
    <div ref={wrap} className="relative">
      <input type="hidden" name={name} value={iso === "invalid" ? "?" : iso} ref={hidden} />
      <input
        type="text"
        dir="ltr"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        maxLength={12}
        onChange={(e) => onType(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={onBlur}
        className={`${className} ${iso === "invalid" ? "!border-red-400" : ""}`}
        style={{ textAlign: "right" }}
      />
      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-64 border border-bone bg-white p-3 shadow-lg" dir="rtl" role="dialog" aria-label="انتخاب تاریخ">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => shift(-1)} className="h-8 w-8 text-ash hover:text-ink" aria-label="ماه قبل">›</button>
            <span className="text-sm font-medium">{JALALI_MONTHS[view.jm - 1]} {toFa(view.jy)}</span>
            <button type="button" onClick={() => shift(1)} className="h-8 w-8 text-ash hover:text-ink" aria-label="ماه بعد">‹</button>
          </div>
          <div className="grid grid-cols-7 text-center text-[0.7rem] text-mist">
            {JALALI_WEEKDAYS.map((w) => <span key={w} className="py-1">{w}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-sm">
            {cells.map((d, i) =>
              d === null ? (
                <span key={i} />
              ) : (
                <button
                  key={i}
                  type="button"
                  onClick={() => pick(view.jy, view.jm, d)}
                  className={`h-8 tabular-nums transition-colors ${
                    sel && sel.jy === view.jy && sel.jm === view.jm && sel.jd === d
                      ? "bg-ink text-paper"
                      : today.jy === view.jy && today.jm === view.jm && today.jd === d
                        ? "border border-ink hover:bg-linen"
                        : "hover:bg-linen"
                  }`}
                >
                  {toFa(d)}
                </button>
              ),
            )}
          </div>
          <div className="mt-2 flex justify-between border-t border-bone pt-2 text-xs">
            <button type="button" className="text-ash hover:text-ink" onClick={() => pick(today.jy, today.jm, today.jd)}>امروز</button>
            <button type="button" className="text-ash hover:text-ink" onClick={() => { setIso(""); setText(""); setOpen(false); }}>پاک کردن</button>
          </div>
        </div>
      )}
    </div>
  );
}

function todayJ() {
  const n = tehranParts(new Date());
  return toJalali(n.y, n.m, n.d);
}
