import { PROVINCES, slugify, toEn } from "@/lib/format";

/**
 * وضعیت بازگشتی اکشن‌های فرم.
 * - errors: خطای هر فیلد (کلید = name فیلد)
 * - values: مقادیر پاک‌سازی‌شده‌ی ارسالی، برای اینکه با خطا، ورودی‌های کاربر پاک نشود
 */
export type ActionState = {
  ok: boolean;
  message: string;
  errors?: Record<string, string>;
  values?: Record<string, string>;
} | null;

/* ------------------------------------------------------------------ */
/* Sanitization                                                        */
/* ------------------------------------------------------------------ */

// کاراکترهای کنترلی، فاصله‌های صفر‌عرض (به‌جز نیم‌فاصله) و کاراکترهای جهت‌دهی مخفی
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200D\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
// تگ‌های HTML
const TAGS = /<\/?[a-zA-Z!][^>]*>?/g;

const fixLetters = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک");

/** متن تک‌خطی: حذف تگ و کاراکتر مخفی، یکسان‌سازی حروف و ارقام، فشرده‌سازی فاصله‌ها */
export function cleanLine(input: unknown, max = 200): string {
  const s = fixLetters(toEn(String(input ?? "").normalize("NFC")))
    .replace(INVISIBLE, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(TAGS, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return s.slice(0, max);
}

/** متن چندخطی (توضیحات، پیام‌ها): خط‌های جدید حفظ می‌شود */
export function cleanText(input: unknown, max = 2000): string {
  const s = fixLetters(String(input ?? "").normalize("NFC"))
    .replace(/\r\n?/g, "\n")
    .replace(INVISIBLE, "")
    .replace(TAGS, "")
    .replace(/[<>]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return s.slice(0, max);
}

/** فقط ارقام (ارقام فارسی و عربی هم پذیرفته می‌شود) */
export function digitsOnly(input: unknown): string {
  return toEn(String(input ?? "")).replace(/\D/g, "");
}

/** شماره موبایل به فرم استاندارد 09xxxxxxxxx (پیشوند +98 و 0098 هم پذیرفته می‌شود) */
export function cleanPhone(input: unknown): string {
  let d = digitsOnly(input);
  if (d.startsWith("0098")) d = "0" + d.slice(4);
  else if (d.startsWith("98") && d.length === 12) d = "0" + d.slice(2);
  else if (d.length === 10 && d.startsWith("9")) d = "0" + d;
  return d;
}

/** عدد صحیح؛ جداکننده‌ی هزارگان و فاصله نادیده گرفته می‌شود. ورودی نامعتبر => NaN */
export function parseInteger(input: unknown): number {
  const raw = toEn(String(input ?? "")).replace(/[,٬،\s]/g, "");
  if (!/^-?\d{1,12}$/.test(raw)) return NaN;
  return parseInt(raw, 10);
}

/* ------------------------------------------------------------------ */
/* Patterns                                                            */
/* ------------------------------------------------------------------ */

const PERSON_NAME = /^[\p{L}\u200C][\p{L}\u200C\s.'’-]*$/u;
const PLACE_NAME = /^[\p{L}\u200C][\p{L}\u200C\s.()\-]*$/u;
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
const URL_OR_PATH = /^(\/(?!\/)[A-Za-z0-9_\-./%~]*|https?:\/\/[^\s<>"'`\\]+)$/i;
const HANDLE = /^[A-Za-z0-9._]{1,40}$/;
const COUPON = /^[A-Z0-9_-]{3,30}$/;
const SLUG = /^[\p{L}\p{N}]+(-[\p{L}\p{N}]+)*$/u;
const CODE_REF = /^[A-Za-z0-9\-_./ ]*$/;

export const isEmail = (v: string) => EMAIL.test(v) && v.length <= 120;
export const isSafeUrl = (v: string) => URL_OR_PATH.test(v) && !v.includes("..");

/* ------------------------------------------------------------------ */
/* Check: جمع‌آوری خطاها                                               */
/* ------------------------------------------------------------------ */

export class Check {
  errors: Record<string, string> = {};
  values: Record<string, string> = {};

  /** مقدار پاک‌سازی‌شده را برای بازگرداندن به فرم ذخیره می‌کند */
  keep<T extends string>(field: string, value: T, secret = false): T {
    if (!secret) this.values[field] = value;
    return value;
  }

  fail(field: string, message: string) {
    if (!this.errors[field]) this.errors[field] = message;
  }

  get ok() {
    return Object.keys(this.errors).length === 0;
  }

  /** ساخت پاسخ خطا برای اکشن */
  result(): NonNullable<ActionState> {
    const first = Object.values(this.errors)[0];
    return {
      ok: false,
      message: first ?? "اطلاعات واردشده معتبر نیست.",
      errors: this.errors,
      values: this.values,
    };
  }

  /* ---------- قواعد ---------- */

  required(field: string, value: string, label: string) {
    if (!value) this.fail(field, `${label} را وارد کنید.`);
    return !!value;
  }

  length(field: string, value: string, label: string, min: number, max: number) {
    if (value.length < min) this.fail(field, `${label} باید حداقل ${faNum(min)} کاراکتر باشد.`);
    else if (value.length > max) this.fail(field, `${label} نباید بیشتر از ${faNum(max)} کاراکتر باشد.`);
  }

  personName(field: string, value: string, label = "نام و نام خانوادگی", min = 3) {
    if (!this.required(field, value, label)) return;
    if (value.length < min) return this.fail(field, `${label} باید حداقل ${faNum(min)} کاراکتر باشد.`);
    if (value.length > 60) return this.fail(field, `${label} نباید بیشتر از ۶۰ کاراکتر باشد.`);
    if (!PERSON_NAME.test(value)) return this.fail(field, `${label} فقط می‌تواند شامل حروف باشد.`);
  }

  phone(field: string, value: string, label = "شماره موبایل") {
    if (!this.required(field, value, label)) return;
    if (!/^09\d{9}$/.test(value)) this.fail(field, `${label} معتبر نیست (مثال: ۰۹۱۲۳۴۵۶۷۸۹).`);
  }

  email(field: string, value: string, optional = true) {
    if (!value) {
      if (!optional) this.fail(field, "ایمیل را وارد کنید.");
      return;
    }
    if (!isEmail(value)) this.fail(field, "ایمیل واردشده معتبر نیست (مثال: name@example.com).");
  }

  /** رمز جدید: حداقل ۸ کاراکتر، شامل حرف و عدد */
  newPassword(field: string, value: string, label = "رمز عبور") {
    if (!value) return this.fail(field, `${label} را وارد کنید.`);
    if (value.length < 8) return this.fail(field, `${label} باید حداقل ۸ کاراکتر باشد.`);
    if (value.length > 64) return this.fail(field, `${label} نباید بیشتر از ۶۴ کاراکتر باشد.`);
    if (!/[A-Za-z\u0600-\u06FF]/.test(value) || !/[0-9۰-۹]/.test(value))
      return this.fail(field, `${label} باید ترکیبی از حروف و اعداد باشد.`);
  }

  province(field: string, value: string) {
    if (!value) return this.fail(field, "استان را انتخاب کنید.");
    if (!PROVINCES.includes(value)) this.fail(field, "استان انتخاب‌شده معتبر نیست.");
  }

  city(field: string, value: string) {
    if (!this.required(field, value, "شهر")) return;
    if (value.length < 2 || value.length > 40) return this.fail(field, "نام شهر باید بین ۲ تا ۴۰ حرف باشد.");
    if (!PLACE_NAME.test(value)) this.fail(field, "نام شهر فقط می‌تواند شامل حروف باشد.");
  }

  address(field: string, value: string) {
    if (!this.required(field, value, "آدرس کامل")) return;
    if (value.length < 10) return this.fail(field, "آدرس باید حداقل ۱۰ کاراکتر باشد.");
    if (value.length > 400) return this.fail(field, "آدرس نباید بیشتر از ۴۰۰ کاراکتر باشد.");
    if (!/\p{L}/u.test(value)) this.fail(field, "آدرس باید شامل حروف باشد.");
  }

  postalCode(field: string, value: string, optional = true) {
    if (!value) {
      if (!optional) this.fail(field, "کد پستی را وارد کنید.");
      return;
    }
    if (!/^\d{10}$/.test(value)) this.fail(field, "کد پستی باید دقیقاً ۱۰ رقم باشد.");
  }

  couponCode(field: string, value: string) {
    if (!this.required(field, value, "کد تخفیف")) return;
    if (!COUPON.test(value)) this.fail(field, "کد تخفیف فقط شامل حروف انگلیسی، عدد، خط تیره و زیرخط (۳ تا ۳۰ کاراکتر) باشد.");
  }

  slug(field: string, value: string, label = "نامک") {
    if (!value) return;
    if (value.length > 120) return this.fail(field, `${label} نباید بیشتر از ۱۲۰ کاراکتر باشد.`);
    // فاصله و نویسه‌های اضافه خودکار به خط تیره تبدیل/حذف می‌شود؛ فقط اگر چیزی باقی نماند خطاست
    if (!slugify(value) || !SLUG.test(slugify(value))) this.fail(field, `${label} باید شامل حداقل یک حرف یا عدد باشد.`);
  }

  url(field: string, value: string, label = "آدرس", optional = true) {
    if (!value) {
      if (!optional) this.fail(field, `${label} را وارد کنید.`);
      return;
    }
    if (!isSafeUrl(value) || value.length > 500)
      this.fail(field, `${label} معتبر نیست (باید با / یا https:// شروع شود).`);
  }

  handle(field: string, value: string, label: string) {
    if (value && !HANDLE.test(value)) this.fail(field, `${label} فقط می‌تواند شامل حروف انگلیسی، عدد، نقطه و زیرخط باشد.`);
  }

  ref(field: string, value: string, label: string) {
    if (value && !CODE_REF.test(value)) this.fail(field, `${label} فقط می‌تواند شامل حروف انگلیسی، عدد و - _ . / باشد.`);
  }

  /** عدد صحیح در بازه؛ مقدار عددی (یا NaN) را برمی‌گرداند */
  int(field: string, raw: string, label: string, min: number, max: number) {
    const n = parseInteger(raw);
    if (!Number.isFinite(n)) {
      this.fail(field, raw ? `${label} باید یک عدد صحیح باشد.` : `${label} را وارد کنید.`);
      return NaN;
    }
    if (n < min || n > max) {
      this.fail(field, `${label} باید بین ${faNum(min)} تا ${faNum(max)} باشد.`);
      return NaN;
    }
    return n;
  }
}

export function faNum(n: number): string {
  return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

/** خواندن امن مقدار فرم به‌صورت رشته */
export const field = (fd: FormData, k: string): string => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
