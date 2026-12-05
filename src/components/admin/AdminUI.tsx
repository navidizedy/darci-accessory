"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { IconSearch } from "../Icons";

export function SearchInput({ placeholder = "جستجو…", param = "q" }: { placeholder?: string; param?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [v, setV] = useState(sp.get(param) ?? "");
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      const next = new URLSearchParams(sp.toString());
      if (v.trim()) next.set(param, v.trim());
      else next.delete(param);
      next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  return (
    <div className="relative">
      <IconSearch width={18} height={18} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-mist" />
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full min-w-56 border border-bone bg-white ps-10 pe-3 text-sm outline-none transition-colors focus:border-ink"
      />
    </div>
  );
}

export function ParamSelect({
  param,
  options,
  label,
}: {
  param: string;
  options: { value: string; label: string }[];
  label: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <select
      value={sp.get(param) ?? ""}
      aria-label={label}
      onChange={(e) => {
        const next = new URLSearchParams(sp.toString());
        if (e.target.value) next.set(param, e.target.value);
        else next.delete(param);
        next.delete("page");
        const qs = next.toString();
        start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
      }}
      className={`h-10 border border-bone bg-white px-3 text-sm outline-none focus:border-ink ${pending ? "opacity-60" : ""}`}
    >
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`border border-bone bg-white ${className}`}>
      {title && (
        <header className="flex items-center justify-between border-b border-bone px-5 py-4">
          <h2 className="text-sm font-medium">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
