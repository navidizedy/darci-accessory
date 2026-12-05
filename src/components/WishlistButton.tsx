"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toggleWishlist } from "@/app/actions/panel";

export function WishlistButton({ productId, initial, loggedIn }: { productId: number; initial: boolean; loggedIn: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const login = () => router.push(`/login?next=${encodeURIComponent(path)}`);

  const click = () => {
    if (!loggedIn) return login();
    start(async () => {
      const r = await toggleWishlist(productId);
      if (r.needLogin) login();
      else if (r.ok) setOn(!!r.wished);
    });
  };

  return (
    <button type="button" className={`v-wish ${on ? "on" : ""}`} onClick={click} disabled={pending} aria-pressed={on}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />
      </svg>
      {on ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
    </button>
  );
}
