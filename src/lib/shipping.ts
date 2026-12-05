/** شیوه‌های ارسال فروشگاه (بدون وابستگی به دیتابیس؛ قابل استفاده در کلاینت و سرور) */

export type ShippingId = "post" | "tipax" | "courier";

export type ShippingMethod = {
  id: ShippingId;
  label: string;
  /** هزینه‌ی ارسال که هنگام ثبت سفارش به مبلغ قابل پرداخت اضافه می‌شود (تومان) */
  cost: number;
  /** هزینه‌ی ارسال هنگام تحویل توسط مشتری پرداخت می‌شود */
  payOnDelivery: boolean;
  desc: string;
  short: string;
};

export const POST_COST = 140_000;

export const SHIPPING_METHODS: Record<ShippingId, ShippingMethod> = {
  post: {
    id: "post",
    label: "پست پیشتاز",
    cost: POST_COST,
    payOnDelivery: false,
    desc: "ارسال به سراسر ایران با پست پیشتاز؛ هزینه‌ی ارسال ۱۴۰٬۰۰۰ تومان به مبلغ سفارش اضافه می‌شود.",
    short: "۱۴۰٬۰۰۰ تومان",
  },
  tipax: {
    id: "tipax",
    label: "تیپاکس (پس‌کرایه)",
    cost: 0,
    payOnDelivery: true,
    desc: "ارسال با تیپاکس؛ کرایه به‌صورت پس‌کرایه است و هنگام تحویل بسته به تیپاکس پرداخت می‌شود.",
    short: "پس‌کرایه",
  },
  courier: {
    id: "courier",
    label: "پیک (فقط تهران و کرج)",
    cost: 0,
    payOnDelivery: true,
    desc: "ارسال با پیک فقط برای تهران و کرج؛ کرایه‌ی پیک را مشتری هنگام تحویل بسته به پیک می‌پردازد.",
    short: "کرایه هنگام تحویل",
  },
};

export const SHIPPING_LIST: ShippingMethod[] = [SHIPPING_METHODS.post, SHIPPING_METHODS.tipax, SHIPPING_METHODS.courier];

export const isShippingId = (v: unknown): v is ShippingId => typeof v === "string" && v in SHIPPING_METHODS;

const norm = (v: string) => v.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, " ").trim();

/** پیک فقط برای شهر تهران و شهر کرج فعال است */
export function courierAvailable(province: string, city: string): boolean {
  const p = norm(province);
  const c = norm(city);
  return (p === "تهران" && c === "تهران") || (p === "البرز" && c === "کرج");
}

/** برچسب نمایشی شیوه‌ی ارسال ذخیره‌شده روی سفارش (سفارش‌های قدیمی بدون شیوه، پس‌کرایه بوده‌اند) */
export function shippingLabel(id: string): string {
  return isShippingId(id) ? SHIPPING_METHODS[id].label : "ارسال پس‌کرایه";
}

/** توضیح کوتاه هزینه‌ی ارسال سفارش ثبت‌شده */
export function shippingNote(id: string, cost: number): string {
  if (id === "post") return cost > 0 ? "هزینه‌ی ارسال پست پیشتاز در مبلغ نهایی سفارش لحاظ شده است." : "";
  if (id === "courier") return "کرایه‌ی پیک را هنگام تحویل بسته مستقیماً به پیک پرداخت می‌کنید.";
  return "کرایه‌ی ارسال به‌صورت پس‌کرایه هنگام تحویل بسته پرداخت می‌شود.";
}
