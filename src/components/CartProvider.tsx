"use client";

import { useToast } from "./Toaster";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type CartItem = {
  key: string;
  id: number;
  slug: string;
  name: string;
  price: number;
  image: string;
  qty: number;
  stock: number;
  design: string;
  color: string;
  size: string;
};

type Ctx = {
  items: CartItem[];
  ready: boolean;
  count: number;
  subtotal: number;
  add: (item: Omit<CartItem, "qty" | "key">, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  /** کد تخفیفی که در سبد خرید وارد شده (در مرحله‌ی تکمیل سفارش دوباره اعتبارسنجی می‌شود) */
  couponCode: string;
  setCouponCode: (code: string) => void;
};

const CartCtx = createContext<Ctx | null>(null);
const STORE = "darci-cart-v2";
const COUPON_STORE = "darci-coupon-v1";

/** پاک‌کردن سبد خرید و کد تخفیف ذخیره‌شده در مرورگر (مثلاً هنگام خروج از حساب) */
export function clearStoredCart() {
  try {
    localStorage.removeItem(STORE);
    localStorage.removeItem(COUPON_STORE);
  } catch {}
}

/** مثل useShop ولی بیرون از CartProvider (مثل پنل مدیریت) خطا نمی‌دهد */
export function useShopOptional() {
  return useContext(CartCtx);
}

export function useShop() {
  const c = useContext(CartCtx);
  if (!c) throw new Error("useShop must be used inside CartProvider");
  return c;
}

/** داده‌ی ذخیره‌شده در مرورگر قابل اعتماد نیست؛ فقط آیتم‌های معتبر پذیرفته می‌شود */
function parseCart(raw: string): CartItem[] {
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) return [];
  const safeSrc = (v: unknown) => (typeof v === "string" && /^(\/(?!\/)|https?:\/\/)/i.test(v) ? v : "");
  const out: CartItem[] = [];
  for (const x of data.slice(0, 50)) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const id = Number(o.id);
    const qty = Math.floor(Number(o.qty));
    const price = Number(o.price);
    const stock = Number(o.stock);
    if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(price) || price < 0 || !Number.isFinite(qty) || qty < 1) continue;
    const design = typeof o.design === "string" ? o.design.slice(0, 40) : "";
    const color = typeof o.color === "string" ? o.color.slice(0, 40) : "";
    const size = typeof o.size === "string" ? o.size.slice(0, 40) : "";
    out.push({
      key: `${id}|${design}|${color}|${size}`,
      id,
      slug: typeof o.slug === "string" ? o.slug.slice(0, 160) : "",
      name: typeof o.name === "string" ? o.name.slice(0, 160) : "",
      price,
      image: safeSrc(o.image),
      qty: Math.min(qty, 99),
      stock: Number.isFinite(stock) ? stock : 99,
      design,
      color,
      size,
    });
  }
  return out;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [couponCode, setCouponState] = useState("");
  const toaster = useToast();
  const itemsRef = useRef(items);

  useEffect(() => {
    try {
      const c = localStorage.getItem(STORE);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (c) setItems(parseCart(c));
      const cc = localStorage.getItem(COUPON_STORE);
      if (cc && /^[A-Z0-9_-]{3,30}$/.test(cc)) setCouponState(cc);
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    itemsRef.current = items;
    if (ready) localStorage.setItem(STORE, JSON.stringify(items));
  }, [items, ready]);

  const setCouponCode = useCallback((code: string) => {
    setCouponState(code);
    try {
      if (code) localStorage.setItem(COUPON_STORE, code);
      else localStorage.removeItem(COUPON_STORE);
    } catch {}
  }, []);

  const add = useCallback(
    (item: Omit<CartItem, "qty" | "key">, qty = 1) => {
      const key = `${item.id}|${item.design}|${item.color}|${item.size}`;
      setItems((prev) => {
        const ex = prev.find((i) => i.key === key);
        const max = Math.max(item.stock, 1);
        if (ex) return prev.map((i) => (i.key === key ? { ...i, ...item, key, qty: Math.min(i.qty + qty, max) } : i));
        return [...prev, { ...item, key, qty: Math.min(qty, max) }];
      });
      toaster.success("محصول با موفقیت به سبد خرید اضافه شد", { action: { label: "مشاهده سبد خرید", href: "/cart" } });
    },
    [toaster],
  );
  const setQty = useCallback(
    (key: string, qty: number) =>
      setItems((p) => p.map((i) => (i.key === key ? { ...i, qty: Math.max(1, Math.min(qty, Math.max(i.stock, 1), 99)) } : i))),
    [],
  );
  const remove = useCallback(
    (key: string) => {
      const item = itemsRef.current.find((i) => i.key === key);
      if (!item) return;
      setItems((p) => p.filter((i) => i.key !== key));
      toaster.info(`«${item.name}» از سبد خرید حذف شد`, {
        action: { label: "بازگردانی", onClick: () => setItems((p) => (p.some((i) => i.key === key) ? p : [...p, item])) },
      });
    },
    [toaster],
  );
  const clear = useCallback(() => {
    setItems([]);
    setCouponCode("");
  }, [setCouponCode]);

  const value = useMemo<Ctx>(
    () => ({
      items,
      ready,
      count: items.reduce((s, i) => s + i.qty, 0),
      subtotal: items.reduce((s, i) => s + i.qty * i.price, 0),
      add,
      setQty,
      remove,
      clear,
      couponCode,
      setCouponCode,
    }),
    [items, ready, add, setQty, remove, clear, couponCode, setCouponCode],
  );

  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}
