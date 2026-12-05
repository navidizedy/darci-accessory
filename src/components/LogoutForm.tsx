"use client";

import type { ReactNode } from "react";
import { logoutAction } from "@/app/actions/auth";
import { clearStoredCart, useShopOptional } from "./CartProvider";

/** فرم خروج از حساب؛ سبد خرید و کد تخفیف ذخیره‌شده‌ی مرورگر هم پاک می‌شود تا برای کاربر بعدی نماند */
export function LogoutForm({ children }: { children: ReactNode }) {
  const shop = useShopOptional();
  return (
    <form
      action={logoutAction}
      onSubmit={() => {
        shop?.clear();
        clearStoredCart();
      }}
    >
      {children}
    </form>
  );
}
