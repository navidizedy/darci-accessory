import Link from "next/link";
import { toFa } from "@/lib/format";

export function VPagination({ page, pageCount, params, base }: { page: number; pageCount: number; params: Record<string, string>; base: string }) {
  if (pageCount <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams(params);
    if (p > 1) sp.set("page", String(p));
    else sp.delete("page");
    const q = sp.toString();
    return q ? `${base}?${q}` : base;
  };
  const nums: (number | "…")[] = [];
  for (let p = 1; p <= pageCount; p++)
    if (p === 1 || p === pageCount || Math.abs(p - page) <= 1) nums.push(p);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  return (
    <nav className="v-pager" aria-label="صفحه‌بندی">
      {nums.map((n, i) =>
        n === "…" ? <span key={`e${i}`}>…</span> : n === page ? <span key={n} className="cur" aria-current="page">{toFa(n)}</span> : <Link key={n} href={href(n)}>{toFa(n)}</Link>,
      )}
    </nav>
  );
}
