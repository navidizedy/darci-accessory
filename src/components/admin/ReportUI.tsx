import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { formatPrice, formatShortDate, toFa } from "@/lib/format";
import { JalaliDateInput } from "@/components/JalaliDateInput";
import { PRESETS, rangeQuery, type Range } from "@/lib/report";

export function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "red" | "green" | "amber" }) {
  const c = tone === "red" ? "text-red-600" : tone === "green" ? "text-emerald-700" : tone === "amber" ? "text-amber-700" : "";
  return (
    <div className="border border-bone bg-white p-5">
      <p className="text-xs text-ash">{label}</p>
      <p className={`mt-3 text-2xl font-light tabular-nums ${c}`}>{value}</p>
      {sub && <p className="mt-2 text-xs text-mist">{sub}</p>}
    </div>
  );
}

export function KpiGrid({ children, cols = 4 }: { children: ReactNode; cols?: 3 | 4 }) {
  return <div className={`grid gap-4 sm:grid-cols-2 ${cols === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>{children}</div>;
}

export function Tabs({ items, current, base, keep }: { items: { key: string; label: string }[]; current: string; base: string; keep?: string }) {
  return (
    <div className="flex flex-wrap gap-1 border-b border-bone">
      {items.map((t) => (
        <Link
          key={t.key}
          href={`${base}?tab=${t.key}${keep ? `&${keep}` : ""}`}
          className={`-mb-px border-b-2 px-4 py-2.5 text-sm transition-colors ${current === t.key ? "border-ink text-ink" : "border-transparent text-ash hover:text-ink"}`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function RangeBar({ range, tab, base = "/admin/reports", exportType }: { range: Range; tab?: string; base?: string; exportType?: string }) {
  return (
    <div className="flex flex-wrap items-end gap-3 border border-bone bg-white p-4">
      <div className="flex flex-wrap gap-1">
        {PRESETS.map((p) => (
          <Link
            key={p.key}
            href={`${base}?${tab ? `tab=${tab}&` : ""}range=${p.key}`}
            className={`px-3 py-2 text-xs transition-colors ${range.key === p.key ? "bg-ink text-paper" : "bg-linen text-ash hover:text-ink"}`}
          >
            {p.label}
          </Link>
        ))}
      </div>
      <form method="get" action={base} className="flex flex-wrap items-end gap-2">
        {tab && <input type="hidden" name="tab" value={tab} />}
        <label className="text-xs text-ash">
          از تاریخ
          <div className="mt-1 w-36"><JalaliDateInput name="from" defaultValue={range.fromStr} className="block h-9 w-full border border-bone bg-white px-2 text-sm outline-none focus:border-ink" /></div>
        </label>
        <label className="text-xs text-ash">
          تا تاریخ
          <div className="mt-1 w-36"><JalaliDateInput name="to" defaultValue={range.toStr} className="block h-9 w-full border border-bone bg-white px-2 text-sm outline-none focus:border-ink" /></div>
        </label>
        <button className="btn btn-sm !h-9">اعمال</button>
      </form>
      <div className="flex-1" />
      {exportType && (
        <Link href={`/admin/reports/export?type=${exportType}&${rangeQuery(range)}`} className="btn btn-outline btn-sm !h-9" prefetch={false}>
          دریافت خروجی اکسل (CSV)
        </Link>
      )}
    </div>
  );
}

/** نمودار میله‌ای ساده؛ مقدار هر ستون با نگه‌داشتن موس نمایش داده می‌شود */
export function BarChart({ data, monthly, unit = "تومان", countLabel = "سفارش" }: { data: { date: Date; sum: number; n: number }[]; monthly?: boolean; unit?: string; countLabel?: string }) {
  const max = Math.max(1, ...data.map((d) => d.sum));
  const every = Math.max(1, Math.ceil(data.length / 14));
  const fmt = (d: Date) =>
    monthly ? new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", month: "short", year: "2-digit" }).format(d) : formatShortDate(d);
  return (
    <div className="p-5">
      <div className="flex h-56 items-end gap-1" dir="ltr">
        {data.map((d, i) => (
          <div key={i} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
            <div className="w-full bg-ink/80 transition-colors group-hover:bg-ink" style={{ height: `${Math.max(d.sum ? 2 : 0, (d.sum / max) * 100)}%` }} />
            <div className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap bg-ink px-2.5 py-1.5 text-[0.7rem] text-paper opacity-0 transition-opacity group-hover:opacity-100" dir="rtl">
              {fmt(d.date)} · {formatPrice(d.sum)} {unit} · {toFa(d.n)} {countLabel}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-1" dir="ltr">
        {data.map((d, i) => (
          <span key={i} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[0.6rem] text-mist">
            {i % every === 0 ? fmt(d.date) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * فهرست با نوار درصد.
 * مقدار اصلی هر ردیف (value) همراه با واحدش (unit) نمایش داده می‌شود و اطلاعات تکمیلی (extras)
 * هر کدام با برچسب کامل (مثلاً «۲۵٪ از کل» یا «مبلغ: ۱۲٬۰۰۰ تومان») زیر نوار می‌آیند تا تعداد، درصد و قیمت با هم اشتباه نشوند.
 */
export function BarList({ rows, valueLabel, unit }: { rows: { label: string; value: number; extras?: string[] }[]; valueLabel?: (v: number) => string; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="p-8 text-center text-sm text-ash">داده‌ای در این بازه وجود ندارد.</p>;
  return (
    <ul className="space-y-4 p-5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{r.label}</span>
            <span className="shrink-0 font-medium tabular-nums text-ink">
              {valueLabel ? valueLabel(r.value) : toFa(r.value)}
              {unit && <span className="ms-1 text-xs font-normal text-mist">{unit}</span>}
            </span>
          </div>
          <div className="h-1.5 bg-linen">
            <div className="h-full bg-ink" style={{ width: `${(r.value / max) * 100}%` } as CSSProperties} />
          </div>
          {r.extras && r.extras.length > 0 && (
            <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-mist">
              {r.extras.map((e) => <span key={e}>{e}</span>)}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Empty({ children = "داده‌ای در این بازه وجود ندارد." }: { children?: ReactNode }) {
  return <p className="p-8 text-center text-sm text-ash">{children}</p>;
}

export const pct = (a: number, b: number) => (b > 0 ? `${toFa(Math.round((a / b) * 100))}٪` : "—");
