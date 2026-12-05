/** تبدیل تاریخ میلادی ⇄ شمسی (الگوریتم jalaali) و ابزارهای تقویم شمسی */

import { tehranParts } from "./tz";

const DIV = (a: number, b: number) => Math.trunc(a / b);
const MOD = (a: number, b: number) => a - Math.trunc(a / b) * b;

const BREAKS = [-61, 9, 38, 199, 426, 686, 896, 1037, 1202, 1456, 1694, 1862, 2060, 2149, 2227, 2321, 2423, 2535, 2663, 2793, 2907, 3040, 3158, 3267, 3335];

function jalCal(jy: number) {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jm = 0;
  let jump = 0;
  for (let i = 1; i < bl; i += 1) {
    jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += DIV(jump, 33) * 8 + DIV(MOD(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += DIV(n, 33) * 8 + DIV(MOD(n, 33) + 3, 4);
  if (MOD(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = DIV(gy, 4) - DIV((DIV(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + DIV(jump + 4, 33) * 33;
  let leap = MOD(MOD(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number) {
  let d = DIV((gy + DIV(gm - 8, 6) + 100100) * 1461, 4) + DIV(153 * MOD(gm + 9, 12) + 2, 5) + gd - 34840408;
  d = d - DIV(DIV(gy + 100100 + DIV(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number) {
  let j = 4 * jdn + 139361631;
  j = j + DIV(DIV(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = DIV(MOD(j, 1461), 4) * 5 + 308;
  const gd = DIV(MOD(i, 153), 5) + 1;
  const gm = MOD(DIV(i, 153), 12) + 1;
  const gy = DIV(j, 1461) - 100100 + DIV(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - DIV(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number) {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) {
      return { jy, jm: 1 + DIV(k, 31), jd: MOD(k, 31) + 1 };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  return { jy, jm: 7 + DIV(k, 30), jd: MOD(k, 30) + 1 };
}

export const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
/** روزهای هفته، از شنبه */
export const JALALI_WEEKDAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

export function isJalaliLeap(jy: number) {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy: number, jm: number) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeap(jy) ? 30 : 29;
}

export function toJalali(gy: number, gm: number, gd: number) {
  return d2j(g2d(gy, gm, gd));
}

export function toGregorian(jy: number, jm: number, jd: number) {
  return d2g(j2d(jy, jm, jd));
}

export function isValidJalali(jy: number, jm: number, jd: number) {
  return jy >= 1300 && jy <= 1600 && jm >= 1 && jm <= 12 && jd >= 1 && jd <= jalaliMonthLength(jy, jm);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** روز هفته‌ی اولین روز ماه شمسی (۰ = شنبه) */
export function jalaliFirstWeekday(jy: number, jm: number) {
  const g = toGregorian(jy, jm, 1);
  const dow = new Date(Date.UTC(g.gy, g.gm - 1, g.gd)).getUTCDay(); // 0 = یکشنبه
  return (dow + 1) % 7;
}

/** «2026-03-21» ← {jy, jm, jd} */
export function isoToJalali(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return toJalali(Number(m[1]), Number(m[2]), Number(m[3]));
}

export const jalaliToIso = (jy: number, jm: number, jd: number) => {
  const g = toGregorian(jy, jm, jd);
  return `${g.gy}-${pad(g.gm)}-${pad(g.gd)}`;
};

/** «1405/09/10» (ارقام انگلیسی) */
export function jalaliText(j: { jy: number; jm: number; jd: number }) {
  return `${j.jy}/${pad(j.jm)}/${pad(j.jd)}`;
}

/** «۱۴۰۵/۰۹/۱۰» یا «1405-9-10» ← «2026-12-01»؛ نامعتبر = null */
export function jalaliTextToIso(text: string) {
  const t = text
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .trim();
  const m = /^(\d{4})\D+(\d{1,2})\D+(\d{1,2})$/.exec(t);
  if (!m) return null;
  const [jy, jm, jd] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!isValidJalali(jy, jm, jd)) return null;
  return jalaliToIso(jy, jm, jd);
}

/** تاریخ و ساعت شمسی برای خروجی CSV: «1405/09/10 14:30» */
export function jalaliDateTimeText(d: Date | string) {
  const t = tehranParts(d);
  const j = toJalali(t.y, t.m, t.d);
  return `${jalaliText(j)} ${pad(t.h)}:${pad(t.mi)}`;
}
