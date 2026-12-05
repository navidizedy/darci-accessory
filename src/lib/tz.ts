/**
 * منطقه‌ی زمانی ثابت پروژه: ایران (Asia/Tehran).
 * همه‌ی تاریخ و ساعت‌ها (نمایش، گزارش‌ها، بازه‌ها و خروجی CSV) صرف‌نظر از منطقه‌ی زمانی سرور یا مرورگر
 * باید با همین توابع محاسبه شوند.
 */
export const TZ = "Asia/Tehran";

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export type TehranParts = { y: number; m: number; d: number; h: number; mi: number; s: number };

/** اجزای میلادی تاریخ به وقت تهران */
export function tehranParts(date: Date | string | number): TehranParts {
  const o: Record<string, number> = {};
  for (const p of partsFmt.formatToParts(new Date(date))) if (p.type !== "literal") o[p.type] = Number(p.value);
  return { y: o.year, m: o.month, d: o.day, h: o.hour % 24, mi: o.minute, s: o.second };
}

/** اختلاف تهران با UTC در آن لحظه (میلی‌ثانیه) */
function offsetMs(date: Date): number {
  const p = tehranParts(date);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(date.getTime() / 1000) * 1000;
}

/** لحظه‌ی دقیق یک تاریخ/ساعت دیواری به وقت تهران (ماه ۱ تا ۱۲؛ سرریز روز/ماه مجاز است) */
export function fromTehran(y: number, m: number, d: number, h = 0, mi = 0, s = 0): Date {
  const wall = Date.UTC(y, m - 1, d, h, mi, s);
  let t = wall - offsetMs(new Date(wall - 3.5 * 3600_000));
  t = wall - offsetMs(new Date(t));
  return new Date(t);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** «2026-03-21» روز میلادی به وقت تهران */
export function tehranIsoDay(date: Date | string | number): string {
  const p = tehranParts(date);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

/** شروع (۰۰:۰۰) امروز یا روز تاریخ داده‌شده به وقت تهران */
export function tehranStartOfDay(date: Date | string | number = new Date()): Date {
  const p = tehranParts(date);
  return fromTehran(p.y, p.m, p.d);
}

/** شروع روز n روز بعد (یا قبل، با n منفی) از روز تاریخ داده‌شده به وقت تهران */
export function tehranAddDays(date: Date, n: number): Date {
  const p = tehranParts(date);
  return fromTehran(p.y, p.m, p.d + n);
}

/** شروع ماه میلادی (به وقت تهران) و n ماه بعد */
export function tehranStartOfMonth(date: Date, addMonths = 0): Date {
  const p = tehranParts(date);
  return fromTehran(p.y, p.m + addMonths, 1);
}

/** «2026-03-21» ← لحظه‌ی شروع یا پایان (۲۳:۵۹:۵۹) آن روز به وقت تهران؛ نامعتبر = null */
export function tehranDayFromIso(v: string, end = false): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = end ? fromTehran(y, mo, d, 23, 59, 59) : fromTehran(y, mo, d);
  const p = tehranParts(dt);
  return p.y === y && p.m === mo && p.d === d ? dt : null;
}
