/**
 * متغیرهای خودکارِ قالب‌های sms.ir (بدون وابستگی به سرور؛ در کلاینت هم استفاده می‌شود).
 *
 * در قالب‌هایی که در پنل sms.ir می‌سازید، پارامترها به شکل #NAME# نوشته می‌شوند.
 * سایت نام پارامتر را (بدون حساسیت به حروف بزرگ/کوچک) با جدول زیر تطبیق می‌دهد و مقدارش را خودکار پر می‌کند:
 *
 *   #CODE#  ← کد تأیید ورود           #NAME#     ← نام مشتری
 *   #ORDER# ← کد سفارش                #TOTAL#    ← مبلغ سفارش (تومان)
 *   #COUNT# ← تعداد اقلام سفارش       #TRACKING# ← کد رهگیری
 *   #PRODUCT# ← نام محصول («موجود شد»)  #LINK#    ← لینک محصول
 *   #DATE#  ← تاریخ امروز (شمسی)       #SITE#     ← آدرس سایت
 *
 * هر پارامتر دیگری (مثلاً #DISCOUNT# برای کد تخفیف) هنگام ارسال گروهی از مدیر پرسیده می‌شود.
 * ⚠️ sms.ir مقدار هر پارامتر را حداکثر ۲۵ کاراکتر می‌پذیرد.
 */
export type VarKey = "code" | "name" | "order" | "total" | "count" | "tracking" | "product" | "link" | "date" | "site";

export const VAR_ALIASES: Record<string, VarKey> = {
  code: "code", otp: "code", verifycode: "code", verificationcode: "code",
  name: "name", customername: "name", fullname: "name", username: "name", customer: "name",
  order: "order", ordercode: "order", orderid: "order", ordernumber: "order", ordernum: "order",
  total: "total", amount: "total", price: "total", payable: "total", totalprice: "total",
  count: "count", itemscount: "count", itemcount: "count", qty: "count",
  tracking: "tracking", trackingcode: "tracking",
  product: "product", productname: "product",
  link: "link", url: "link", producturl: "link", productlink: "link",
  date: "date", today: "date",
  site: "site", shop: "site", shopname: "site", sitename: "site",
};

export const VAR_LABELS: Record<VarKey, string> = {
  code: "کد تأیید", name: "نام مشتری", order: "کد سفارش", total: "مبلغ سفارش", count: "تعداد اقلام",
  tracking: "کد رهگیری", product: "نام محصول", link: "لینک محصول", date: "تاریخ امروز", site: "آدرس سایت",
};

export const normalizeParamName = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, "");

/** اگر این پارامتر در این موقعیت خودکار پر می‌شود، کلید متغیر را برمی‌گرداند */
export function autoVarFor(paramName: string, available: readonly VarKey[]): VarKey | null {
  const k = VAR_ALIASES[normalizeParamName(paramName)];
  return k && available.includes(k) ? k : null;
}

/** متغیرهای در دسترس در هر موقعیت */
export const CTX_VARS = {
  broadcast: ["name", "date", "site"],
  stock: ["product", "link", "date", "site"],
  order: ["name", "order", "total", "count", "tracking", "date", "site"],
  otp: ["code"],
} as const satisfies Record<string, readonly VarKey[]>;

export const SMS_PARAM_MAX = 25;

/** تعداد بخش‌های پیامک برای یک متن (فارسی/یونیکد: ۷۰ و در چندبخشی ۶۷ — لاتین: ۱۶۰ و ۱۵۳) */
export function smsParts(text: string): { length: number; parts: number; perPart: number } {
  const length = [...text].length;
  const unicode = /[^\x00-\x7F]/.test(text);
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  const parts = length === 0 ? 0 : length <= single ? 1 : Math.ceil(length / multi);
  return { length, parts, perPart: length <= single ? single : multi };
}
