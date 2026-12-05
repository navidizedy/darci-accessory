import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * محدودکننده‌ی نرخ درخواست مبتنی بر PostgreSQL (Fixed Window، جدول rate_limits).
 *
 * - هر «کلید» (مثلاً `otp:0:09123456789` یا `otp-ip:1:1.2.3.4`) یک ردیف دارد و شمارش با یک دستور اتمیک
 *   `INSERT ... ON CONFLICT DO UPDATE` انجام می‌شود؛ درخواست‌های هم‌زمان (حتی از چند نمونه‌ی سرور) هرگز شمارش را گم نمی‌کنند.
 * - داده در دیتابیس است؛ ری‌استارت سرور یا اجرای چند Instance محدودیت‌ها را از بین نمی‌برد.
 * - رفتار نسبت به نسخه‌ی قبلی (Map حافظه) یکسان است: هر فراخوانی یک «تلاش» حساب می‌شود و تا پایان پنجره، از سقف که رد شد رد می‌شود.
 * - در صورت خطای دیتابیس خطا پرتاب می‌شود (Fail-Closed)؛ درخواست حساس بدون محدودیت پذیرفته نمی‌شود.
 */

const MAX_KEY = 200;
const clampKey = (key: string) => (key.length > MAX_KEY ? key.slice(0, MAX_KEY) : key);

export type RateLimitResult = { allowed: boolean; count: number; limit: number; retryAfterMs: number };

/** یک تلاش را می‌شمارد و نتیجه را برمی‌گرداند */
export async function rateLimitHit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const k = clampKey(key);
  const ms = Math.max(1, Math.floor(windowMs));
  const res = await db.execute<{ count: number; retry_ms: number }>(sql`
    INSERT INTO rate_limits AS r (key, count, reset_at)
    VALUES (${k}, 1, now() + make_interval(secs => ${ms / 1000}))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN r.reset_at <= now() THEN 1 ELSE r.count + 1 END,
      reset_at = CASE WHEN r.reset_at <= now() THEN now() + make_interval(secs => ${ms / 1000}) ELSE r.reset_at END
    RETURNING r.count AS count, (extract(epoch FROM (r.reset_at - now())) * 1000)::int AS retry_ms
  `);
  const row = res.rows[0];
  const count = Number(row?.count ?? 1);
  void maybeCleanup();
  return { allowed: count <= limit, count, limit, retryAfterMs: Math.max(0, Number(row?.retry_ms ?? 0)) };
}

/** سازگار با نسخه‌ی قبلی: true یعنی درخواست مجاز است */
export async function rateLimit(key: string, limit = 8, windowMs = 10 * 60 * 1000): Promise<boolean> {
  return (await rateLimitHit(key, limit, windowMs)).allowed;
}

/** چند پنجره را پشت‌سرهم می‌شمارد (همه باید مجاز باشند). با اولین رد شدن ادامه نمی‌دهد. */
export async function rateLimitAll(rules: { key: string; limit: number; windowMs: number }[]): Promise<boolean> {
  for (const r of rules) if (!(await rateLimit(r.key, r.limit, r.windowMs))) return false;
  return true;
}

/** بدون شمارش: آیا این کلید همین حالا به سقف رسیده است؟ (برای محدودیت «تلاش‌های ناموفق») */
export async function rateLimitBlocked(key: string, limit: number): Promise<boolean> {
  const res = await db.execute<{ blocked: boolean }>(sql`
    SELECT (count >= ${limit} AND reset_at > now()) AS blocked FROM rate_limits WHERE key = ${clampKey(key)}
  `);
  return res.rows[0]?.blocked === true;
}

/** پاک‌کردن ردیف‌های منقضی؛ حداکثر یک بار در دقیقه در هر پروسه */
const g = globalThis as typeof globalThis & { __rlCleanupAt?: number };
async function maybeCleanup() {
  const now = Date.now();
  if (g.__rlCleanupAt && now - g.__rlCleanupAt < 60_000) return;
  g.__rlCleanupAt = now;
  try {
    await db.execute(sql`DELETE FROM rate_limits WHERE reset_at < now() - interval '1 hour'`);
  } catch {
    /* پاکسازی بی‌اهمیت است */
  }
}
