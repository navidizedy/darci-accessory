import crypto from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, type User } from "@/db/schema";
import { isStaff, isSuperAdmin } from "@/lib/roles";
import { logAuditSafe } from "@/lib/audit";

const COOKIE = "darci_session";
const HOUR = 60 * 60;
const MINUTE = 60;

/**
 * سیاست عمر نشست بر اساس نقش (ثانیه):
 * - absolute: عمر مطلق از لحظه‌ی ورود؛ با فعالیت تمدید نمی‌شود.
 * - idle: حداکثر زمان عدم فعالیت (null = بدون محدودیت جداگانه).
 */
export const SESSION_POLICY: Record<"customer" | "admin" | "super_admin", { absolute: number; idle: number | null }> = {
  customer: { absolute: 7 * 24 * HOUR, idle: null }, // کاربر: ۷ روز ثابت
  admin: { absolute: 12 * HOUR, idle: 30 * MINUTE }, // مدیر: ۱۲ ساعت، ۳۰ دقیقه عدم فعالیت
  super_admin: { absolute: 8 * HOUR, idle: 15 * MINUTE }, // مالک سیستم: ۸ ساعت، ۱۵ دقیقه عدم فعالیت
};
const MAX_ABSOLUTE = Math.max(...Object.values(SESSION_POLICY).map((p) => p.absolute));

function policyFor(role: string | null | undefined) {
  return role === "super_admin" || role === "admin" ? SESSION_POLICY[role] : SESSION_POLICY.customer;
}
const isProd = process.env.NODE_ENV === "production";

/**
 * کلید امضای نشست و کد یکبارمصرف (SESSION_SECRET).
 * در production وجود کلید معتبر (حداقل ۳۲ نویسه) «اجباری» است؛ در نبود آن برنامه با خطای واضح متوقف می‌شود
 * (کلید تصادفی موقت ساخته نمی‌شود). در توسعه (NODE_ENV≠production) فقط یک مقدار ثابت غیرامن استفاده می‌شود.
 */
export const SESSION_SECRET_MIN_LENGTH = 32;

export class SessionSecretError extends Error {
  constructor(detail: string) {
    super(
      `[FATAL] SESSION_SECRET ${detail} — در حالت production باید یک مقدار تصادفی حداقل ${SESSION_SECRET_MIN_LENGTH} نویسه‌ای در متغیرهای محیطی سرور تنظیم شود. ` +
        `برای ساخت: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`,
    );
    this.name = "SessionSecretError";
  }
}

/** بررسی SESSION_SECRET؛ در production اگر نبود یا ضعیف بود SessionSecretError پرتاب می‌کند */
export function assertSessionSecret(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== "production") return;
  const v = (env.SESSION_SECRET ?? "").trim();
  if (!v) throw new SessionSecretError("تنظیم نشده است");
  if (v.length < SESSION_SECRET_MIN_LENGTH) throw new SessionSecretError(`بسیار کوتاه است (${v.length} نویسه)`);
}

export function sessionSecret(): string {
  if (isProd) {
    assertSessionSecret();
    return (process.env.SESSION_SECRET ?? "").trim();
  }
  const env = process.env.SESSION_SECRET;
  return env && env.length >= 16 ? env : "dev-only-secret-not-for-production";
}

/** آی‌پی کلاینت؛ پشت پروکسی باید X-Real-IP یا X-Forwarded-For توسط وب‌سرور تنظیم شود */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-real-ip")?.trim() || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  return ip.slice(0, 64);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const orig = Buffer.from(hash, "hex");
  return orig.length === test.length && crypto.timingSafeEqual(orig, test);
}

function sign(payload: string) {
  return crypto.createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export async function createSession(userId: number) {
  // نسخه‌ی نشست کاربر در توکن ثبت می‌شود؛ با لغو دسترسی/مسدودسازی همه‌ی توکن‌های قبلی باطل می‌شوند
  const [row] = await db.select({ sv: users.sessionVersion, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  const maxAge = policyFor(row?.role).absolute;
  const sid = crypto.randomBytes(24).toString("base64url");
  await db.insert(sessions).values({ id: sid, userId });
  // پاکسازی نشست‌های منقضی‌شده (هیچ نشستی بیش از بلندترین عمر مطلق زنده نمی‌ماند)
  await db
    .delete(sessions)
    .where(lt(sessions.createdAt, sql`now() - make_interval(secs => ${MAX_ABSOLUTE})`))
    .catch(() => {});
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, sv: row?.sv ?? 0, sid, exp: Date.now() + maxAge * 1000 }),
  ).toString("base64url");
  const jar = await cookies();
  // کوکی روی HTTPS به‌صورت Secure ثبت می‌شود (تشخیص خودکار از X-Forwarded-Proto)؛ COOKIE_SECURE=1 آن را اجباری می‌کند
  const proto = (await headers()).get("x-forwarded-proto");
  const secure = process.env.COOKIE_SECURE === "1" || proto === "https";
  jar.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  const [payload, sig] = raw?.split(".") ?? [];
  if (payload && sig && sign(payload) === sig) {
    try {
      const data = JSON.parse(Buffer.from(payload, "base64url").toString());
      if (typeof data.sid === "string") await db.delete(sessions).where(eq(sessions.id, data.sid));
    } catch {
      /* توکن نامعتبر؛ فقط کوکی حذف می‌شود */
    }
  }
  jar.delete(COOKIE);
}

export type SessionUser = Omit<User, "passwordHash">;

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.uid || typeof data.sid !== "string" || data.exp < Date.now()) return null;
    const [u] = await db.select().from(users).where(eq(users.id, data.uid)).limit(1);
    if (!u || u.isBlocked) return null;
    if ((Number(data.sv) || 0) !== u.sessionVersion) return null;

    // عمر مطلق و عدم فعالیت طبق نقشِ فعلی کاربر (همه‌ی مقایسه‌ها با ساعت دیتابیس انجام می‌شود)
    const pol = policyFor(u.role);
    const alive = and(
      eq(sessions.id, data.sid),
      eq(sessions.userId, u.id),
      sql`${sessions.createdAt} > now() - make_interval(secs => ${pol.absolute})`,
    );
    let valid: boolean;
    if (pol.idle !== null) {
      // بررسی و ثبت آخرین فعالیت به‌صورت یک عملیات اتمیک
      const upd = await db
        .update(sessions)
        .set({ lastActivityAt: sql`now()` })
        .where(and(alive, sql`${sessions.lastActivityAt} > now() - make_interval(secs => ${pol.idle})`))
        .returning({ id: sessions.id });
      valid = upd.length > 0;
    } else {
      const sel = await db.select({ id: sessions.id }).from(sessions).where(alive).limit(1);
      valid = sel.length > 0;
    }
    if (!valid) {
      await db.delete(sessions).where(eq(sessions.id, data.sid)).catch(() => {});
      return null;
    }
    const { passwordHash, ...safe } = u;
    return safe;
  } catch {
    return null;
  }
});

/** ورود به پنل مدیریت: مدیر یا مالک سیستم (هر بار از دیتابیس خوانده می‌شود) */
export async function requireAdmin(): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) redirect("/login?next=/admin");
  if (!isStaff(u.role)) redirect("/panel");
  return u;
}

/** فقط مالک سیستم؛ تلاش مدیر معمولی برای ورود به این بخش‌ها در Audit Log ثبت می‌شود */
export async function requireSuperAdmin(what = "super-admin-area"): Promise<SessionUser> {
  const u = await requireAdmin();
  if (!isSuperAdmin(u.role)) {
    await logAuditSafe(u, { action: "security.denied", details: { attempted: what } });
    redirect("/admin");
  }
  return u;
}

/** مثل requireAdmin ولی فعالیت مدیر را هم در گزارش فعالیت‌ها ثبت می‌کند (برای Server Actionها) */
export async function requireAdminAction(action: string): Promise<SessionUser> {
  const u = await requireAdmin();
  await logAuditSafe(u, { action: `admin.${action}` });
  return u;
}

/** مثل requireSuperAdmin برای Server Actionها (بدون ثبت فعالیت عمومی؛ هر اکشن خودش لاگ دقیق می‌نویسد) */
export async function requireSuperAdminAction(action: string): Promise<SessionUser> {
  return requireSuperAdmin(action);
}

export async function requireUser(next = "/panel"): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}

// محدودکننده‌ی نرخ درخواست: مبتنی بر PostgreSQL (lib/rate-limit.ts)؛ همه‌ی فراخوانی‌ها باید await شوند
export { rateLimit, rateLimitAll, rateLimitBlocked, rateLimitHit } from "@/lib/rate-limit";
