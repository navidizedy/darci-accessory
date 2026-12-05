/**
 * سطوح دسترسی سیستم (بدون وابستگی به سرور؛ قابل استفاده در کلاینت هم هست).
 * هیچ‌کدام از این توابع جایگزین بررسی سمت سرور نیستند؛ بررسی نهایی همیشه در
 * اکشن‌ها/ APIها (src/lib/auth.ts) و تریگرهای دیتابیس انجام می‌شود.
 */
export const ROLES = ["customer", "admin", "super_admin"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<string, string> = {
  customer: "مشتری",
  admin: "مدیر",
  super_admin: "مالک سیستم",
};

/** مدیر یا مالک: اجازه‌ی ورود به پنل مدیریت */
export const isStaff = (role: string | null | undefined) => role === "admin" || role === "super_admin";
export const isSuperAdmin = (role: string | null | undefined) => role === "super_admin";

type Actor = { id: number; role: string };
type Target = { id: number; role: string };

/**
 * آیا actor می‌تواند وضعیت مسدودی target را تغییر دهد؟
 * - هیچ‌کس خودش را مسدود نمی‌کند.
 * - مالک سیستم هرگز مسدود نمی‌شود.
 * - مدیر فقط مشتری‌ها را مسدود می‌کند؛ مسدودکردن مدیران فقط با مالک است.
 */
export function canToggleBlock(actor: Actor, target: Target): boolean {
  if (actor.id === target.id) return false;
  if (target.role === "super_admin") return false;
  if (target.role === "admin") return actor.role === "super_admin";
  if (target.role === "customer") return isStaff(actor.role);
  return false;
}

/** ارتقای مشتری به مدیر فقط توسط مالک سیستم */
export function canPromote(actor: Actor, target: Target): boolean {
  return actor.role === "super_admin" && target.role === "customer" && actor.id !== target.id;
}

/** مدیر فقط پروفایل مشتری‌ها (و خودش) را می‌بیند؛ مالک همه را */
export function canViewUser(actor: Actor, target: Target): boolean {
  if (actor.role === "super_admin") return true;
  return actor.role === "admin" && (target.role === "customer" || actor.id === target.id);
}
