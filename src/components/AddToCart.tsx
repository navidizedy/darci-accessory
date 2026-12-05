"use client";

import Link from "next/link";
import { useShop } from "./CartProvider";

const Bag = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 7h14l-1.2 11a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7Z" /><path d="M9 7V5.5a3 3 0 0 1 6 0V7" /></svg>
);

export function AddToCart({
  product,
  available,
  needsOptions,
  href,
}: {
  product: { id: number; slug: string; name: string; price: number; image: string; stock: number };
  available: boolean;
  needsOptions: boolean;
  href: string;
}) {
  const { add } = useShop();
  if (!available) return <button className="v-btn soft sm block" disabled>ناموجود</button>;
  // محصولی که رنگ، طرح یا سایز دارد باید در صفحه‌ی خودش گزینه‌ها انتخاب شود
  if (needsOptions) return <Link href={href} className="v-btn sm block"><Bag />افزودن به سبد</Link>;
  return (
    <button className="v-btn sm block" onClick={() => add({ ...product, design: "", color: "", size: "" })}>
      <Bag />افزودن به سبد
    </button>
  );
}
