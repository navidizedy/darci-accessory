import Link from "next/link";
import { IconHome } from "./Icons";

export type Crumb = { label: string; href?: string };

/** مسیر صفحه (breadcrumb)؛ آخرین مورد صفحه‌ی فعلی است و لینک نمی‌شود */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav className="v-bc" aria-label="مسیر صفحه">
      <ol>
        <li><Link href="/"><IconHome width={15} height={15} />خانه</Link></li>
        {items.map((c, i) =>
          i === items.length - 1 || !c.href ? (
            <li key={i} aria-current={i === items.length - 1 ? "page" : undefined}><span title={c.label}>{c.label}</span></li>
          ) : (
            <li key={i}><Link href={c.href}>{c.label}</Link></li>
          ),
        )}
      </ol>
    </nav>
  );
}
