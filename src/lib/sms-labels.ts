export const SMS_KIND_LABEL: Record<string, string> = {
  otp: "کد ورود",
  order: "ثبت سفارش",
  stock: "موجود شد",
  broadcast: "ارسال گروهی (همه)",
  buyers: "ارسال گروهی (خریداران)",
  test: "آزمایشی",
};

/** وضعیت هر پیامک. «پذیرفته‌شده» یعنی sms.ir درخواست را پذیرفته؛ تحویل قطعی نیست */
export const SMS_STATUS: Record<string, [string, string]> = {
  pending: ["در صف ارسال", "text-ash"],
  processing: ["در حال ارسال", "text-amber-700"],
  accepted: ["پذیرفته‌شده توسط sms.ir", "text-sky-700"],
  delivered: ["تحویل داده شد", "text-emerald-700"],
  failed: ["ناموفق", "text-red-600"],
  unknown: ["نامشخص (نتیجه‌ی ارسال معلوم نیست)", "text-orange-600"],
};

export const CAMPAIGN_STATUS: Record<string, [string, string]> = {
  queued: ["در صف ارسال", "text-amber-700"],
  running: ["در حال ارسال", "text-amber-700"],
  done: ["انجام شد", "text-emerald-700"],
  scheduled: ["زمان‌بندی شده (در صف sms.ir)", "text-sky-700"],
  stopped: ["متوقف شد (خطای پنل)", "text-red-600"],
  interrupted: ["نیمه‌کاره (ری‌استارت سرور)", "text-red-600"],
};

/** وضعیت تحویل پیامک در گزارش‌های sms.ir */
export const DELIVERY_STATE: Record<number, [string, string]> = {
  1: ["رسیده به گوشی", "text-emerald-700"],
  2: ["نرسیده به گوشی", "text-red-600"],
  3: ["رسیده به مخابرات", "text-amber-700"],
  4: ["نرسیده به مخابرات", "text-red-600"],
  5: ["رسیده به اپراتور", "text-amber-700"],
  6: ["ناموفق", "text-red-600"],
  7: ["لیست سیاه", "text-red-600"],
  8: ["نامشخص", "text-ash"],
};
