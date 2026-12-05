import { optionsExhausted } from "./variants";

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function toFa(input: number | string | null | undefined): string {
  if (input === null || input === undefined) return "";
  return String(input).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

export function toEn(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function normalizeFa(input: string): string {
  return toEn(input).replace(/ي/g, "ی").replace(/ك/g, "ک").trim();
}

export function formatNumber(n: number): string {
  return toFa(Math.round(n).toLocaleString("en-US").replace(/,/g, "٬"));
}

export function formatPrice(n: number): string {
  return formatNumber(n);
}

const dateFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "long",
  day: "numeric",
});
const dateTimeFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  hourCycle: "h23",
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const shortFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  month: "short",
  day: "numeric",
});

export const formatDate = (d: Date | string) => dateFmt.format(new Date(d));
export const formatDateTime = (d: Date | string) =>
  dateTimeFmt.format(new Date(d));
export const formatShortDate = (d: Date | string) =>
  shortFmt.format(new Date(d));

export function slugify(input: string): string {
  return normalizeFa(input)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function decodeParam(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

export const ORDER_STATUSES = {
  pending: { label: "در انتظار پرداخت", tone: "amber" },
  processing: { label: "در حال پردازش", tone: "blue" },
  shipped: { label: "ارسال شده", tone: "violet" },
  delivered: { label: "تحویل شده", tone: "green" },
} as const;

export type OrderStatus = keyof typeof ORDER_STATUSES;

export const PAYMENT_METHODS: Record<string, string> = {
  gateway: "پرداخت آنلاین (درگاه)",
  // روش‌های قدیمی؛ فقط برای نمایش سفارش‌های ثبت‌شده قبلی
  card: "کارت به کارت",
  cod: "پرداخت در محل",
};

/**
 * وضعیت‌های پرداخت؛ مطابق نتیجه‌هایی که درگاه زرین‌پال برمی‌گرداند:
 * unpaid = تراکنش ساخته شده و هنوز پرداخت نشده (Authority صادر شده)
 * paid = تأیید موفق (Verify با کد ۱۰۰ یا ۱۰۱)
 * failed = خطا یا ناموفق بودن تأیید تراکنش
 * user_cancelled = بازگشت از درگاه با Status=NOK (انصراف مشتری)
 * expired = پایان مهلت پرداخت بدون نتیجه
 * refunded = بازگشت وجه به مشتری
 */
export const PAYMENT_STATUSES: Record<string, string> = {
  unpaid: "در انتظار پرداخت",
  paid: "پرداخت موفق",
  failed: "پرداخت ناموفق",
  user_cancelled: "انصراف مشتری از پرداخت",
  expired: "منقضی‌شده (پرداخت نشد)",
  refunded: "بازگشت وجه",
};

/** رنگ متن هر وضعیت پرداخت در پنل مدیریت */
export const PAYMENT_TONES: Record<string, string> = {
  unpaid: "text-amber-700",
  paid: "text-emerald-700",
  failed: "text-red-600",
  user_cancelled: "text-orange-600",
  expired: "text-ash",
  refunded: "text-violet-700",
};

/** وضعیت‌هایی که یعنی پرداخت انجام نشده و تراکنش به نتیجه نرسیده است */
export const PAYMENT_FAILED_STATUSES = ["failed", "user_cancelled", "expired"] as const;

export const PROVINCES = [
  "آذربایجان شرقی", "آذربایجان غربی", "اردبیل", "اصفهان", "البرز", "ایلام",
  "بوشهر", "تهران", "چهارمحال و بختیاری", "خراسان جنوبی", "خراسان رضوی",
  "خراسان شمالی", "خوزستان", "زنجان", "سمنان", "سیستان و بلوچستان", "فارس",
  "قزوین", "قم", "کردستان", "کرمان", "کرمانشاه", "کهگیلویه و بویراحمد",
  "گلستان", "گیلان", "لرستان", "مازندران", "مرکزی", "هرمزگان", "همدان", "یزد",
];

export function isValidPhone(p: string): boolean {
  return /^09\d{9}$/.test(toEn(p).trim());
}

type OptionsInfo = Parameters<typeof optionsExhausted>[0];

/** محصول موجود است اگر مدیر آن را «موجود» علامت زده باشد و موجودی انبار بیشتر از صفر باشد. */
export function isAvailable(
  p: { isActive: boolean; stock: number } & Partial<Pick<OptionsInfo, "designs" | "colors" | "sizes" | "soldOutOptions">>,
) {
  if (!p.isActive || p.stock <= 0) return false;
  // اگر همه‌ی گزینه‌های یک گروه (مثلاً همه‌ی رنگ‌ها) ناموجود شده باشند، کل محصول ناموجود است
  return !optionsExhausted({ designs: p.designs ?? [], colors: p.colors ?? null, sizes: p.sizes ?? null, soldOutOptions: p.soldOutOptions });
}

export function effectivePrice(p: { price: number; salePrice: number | null }) {
  return p.salePrice && p.salePrice > 0 && p.salePrice < p.price
    ? p.salePrice
    : p.price;
}

export function discountPercent(p: { price: number; salePrice: number | null }) {
  const e = effectivePrice(p);
  return e < p.price ? Math.round(((p.price - e) / p.price) * 100) : 0;
}

/** شناسه‌ی عددی مثبت از پارامتر آدرس؛ در غیر این صورت 0 */
export function parseId(v: string): number {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 2_000_000_000 ? n : 0;
}

export const TICKET_STATUS: Record<string, [string, string]> = {
  open: ["در انتظار پاسخ", "amber"],
  answered: ["پاسخ داده شده", "green"],
  closed: ["بسته شده", ""],
};
export const DEPARTMENTS: Record<string, string> = { support: "پشتیبانی", order: "سفارش ها", finance: "مالی", technical: "فنی" };
export const TICKET_PRIORITY: Record<string, [string, string]> = {
  normal: ["عادی", ""],
  low: ["کم", "blue"],
  high: ["زیاد", "amber"],
};
/** برچسب‌ها برای نمایش، شامل مقادیر قدیمی تیکت‌های ثبت‌شده‌ی قبلی */
export const DEPARTMENT_LABELS: Record<string, string> = { ...DEPARTMENTS, sales: "فروش و مشاوره" };
export const PRIORITY_LABELS: Record<string, [string, string]> = { ...TICKET_PRIORITY, urgent: ["فوری", "red"] };
