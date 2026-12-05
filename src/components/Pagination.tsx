import Link from "next/link";
import { toFa } from "@/lib/format";
import { IconArrowLeft } from "./Icons";

export function buildHref(
  basePath: string,
  params: Record<string, string | string[] | undefined>,
  patch: Record<string, string | undefined>,
) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...patch })) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val !== undefined && val !== "") sp.set(k, val);
  }
  const s = sp.toString();
  return s ? `${basePath}?${s}` : basePath;
}

export function Pagination({
  basePath,
  params,
  page,
  pageCount,
  variant = "shop",
}: {
  basePath: string;
  params: Record<string, string | string[] | undefined>;
  page: number;
  pageCount: number;
  variant?: "shop" | "admin";
}) {
  if (pageCount <= 1) return null;
  const pages: (number | "…")[] = [];
  for (let i = 1; i <= pageCount; i++) {
    if (i === 1 || i === pageCount || Math.abs(i - page) <= 1) pages.push(i);
    else if (pages[pages.length - 1] !== "…") pages.push("…");
  }
  const href = (p: number) => buildHref(basePath, params, { page: p === 1 ? undefined : String(p) });
  const size = variant === "admin" ? "h-9 min-w-9 text-sm" : "h-11 min-w-11 text-sm";

  return (
    <nav className="mt-12 flex items-center justify-center gap-1.5" aria-label="صفحه‌بندی">
      {page > 1 ? (
        <Link href={href(page - 1)} className={`flex ${size} items-center justify-center border border-bone transition-colors hover:bg-ink hover:text-paper`} aria-label="قبلی">
          <IconArrowLeft width={16} height={16} className="rotate-180" />
        </Link>
      ) : (
        <span className={`flex ${size} items-center justify-center border border-bone opacity-30`}>
          <IconArrowLeft width={16} height={16} className="rotate-180" />
        </span>
      )}
      {pages.map((p, i) =>
        p === "…" ? (
          <span key={`e${i}`} className="px-2 text-mist">…</span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            className={`flex ${size} items-center justify-center border px-2 tabular-nums transition-colors ${
              p === page ? "border-ink bg-ink text-paper" : "border-bone hover:border-ink"
            }`}
          >
            {toFa(p)}
          </Link>
        ),
      )}
      {page < pageCount ? (
        <Link href={href(page + 1)} className={`flex ${size} items-center justify-center border border-bone transition-colors hover:bg-ink hover:text-paper`} aria-label="بعدی">
          <IconArrowLeft width={16} height={16} />
        </Link>
      ) : (
        <span className={`flex ${size} items-center justify-center border border-bone opacity-30`}>
          <IconArrowLeft width={16} height={16} />
        </span>
      )}
    </nav>
  );
}
