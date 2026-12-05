import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { clubLevels, orders, settings, users, type ClubLevel } from "@/db/schema";

/** لیگ‌های پیش‌فرض کلاب مشتریان (مدیر می‌تواند در پنل مدیریت تغییر دهد) */
export const DEFAULT_LEVELS = [
  { name: "پایه", percent: 1, minSpent: 500_000, color: "#7a8190" },
  { name: "برنزی", percent: 2, minSpent: 2_000_000, color: "#b8733a" },
  { name: "نقره‌ای", percent: 3, minSpent: 7_000_000, color: "#8f98a8" },
  { name: "طلایی", percent: 5, minSpent: 15_000_000, color: "#c59a2f" },
  { name: "پلاتینیوم", percent: 10, minSpent: 50_000_000, color: "#4a5bd6" },
];

const SEEDED_KEY = "club_seeded";
export const CLUB_TOP_KEY = "club_show_top";

/** لیگ‌ها از کمترین به بیشترین مبلغ خرید. در اولین اجرا لیگ‌های پیش‌فرض ساخته می‌شود. */
export async function getClubLevels(includeInactive = false): Promise<ClubLevel[]> {
  const [flag] = await db.select().from(settings).where(eq(settings.key, SEEDED_KEY)).limit(1);
  if (!flag) {
    const [{ n }] = await db.select({ n: count() }).from(clubLevels);
    if (n === 0) await db.insert(clubLevels).values(DEFAULT_LEVELS);
    await db.insert(settings).values({ key: SEEDED_KEY, value: "1" }).onConflictDoNothing();
  }
  const q = db.select().from(clubLevels);
  return (includeInactive ? q : q.where(eq(clubLevels.isActive, true))).orderBy(asc(clubLevels.minSpent), asc(clubLevels.id));
}

export async function getClubShowTop(): Promise<boolean> {
  const [r] = await db.select().from(settings).where(eq(settings.key, CLUB_TOP_KEY)).limit(1);
  return r ? r.value !== "0" : true;
}

/** سفارش موفق = پرداخت‌شده */
export async function getUserSpending(userId: number) {
  const [r] = await db
    .select({
      spent: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
      n: count(),
      saved: sql<number>`coalesce(sum(${orders.clubDiscount}), 0)::int`,
    })
    .from(orders)
    .where(and(eq(orders.userId, userId), eq(orders.paymentStatus, "paid")));
  return { spent: r?.spent ?? 0, count: r?.n ?? 0, saved: r?.saved ?? 0 };
}

export function levelFor(levels: ClubLevel[], spent: number): ClubLevel | null {
  let cur: ClubLevel | null = null;
  for (const l of levels) if (spent >= l.minSpent) cur = l;
  return cur;
}

export function nextLevel(levels: ClubLevel[], spent: number): ClubLevel | null {
  return levels.find((l) => spent < l.minSpent) ?? null;
}

/** لیگ و درصد تخفیف خودکار کاربر بر اساس مجموع خرید */
export async function getUserClub(userId: number) {
  const [levels, sp] = await Promise.all([getClubLevels(), getUserSpending(userId)]);
  const level = levelFor(levels, sp.spent);
  return { level, percent: level?.percent ?? 0, ...sp };
}

/** نام کوتاه‌شده برای حفظ حریم خصوصی: «محمد م.» */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length || name.trim() === "کاربر") return "کاربر";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${Array.from(parts[parts.length - 1])[0]}.`;
}

export async function getTopCustomers(limit = 30) {
  return db
    .select({
      userId: orders.userId,
      name: users.name,
      n: count(),
      spent: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
    })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.userId))
    .where(eq(orders.paymentStatus, "paid"))
    .groupBy(orders.userId, users.name)
    .orderBy(desc(count()), desc(sql`sum(${orders.total})`))
    .limit(limit);
}

/** تخفیف کلاب برای مبلغ (پس از کسر کد تخفیف) */
export function clubDiscountOf(amount: number, percent: number) {
  return Math.max(0, Math.floor((amount * percent) / 100));
}
