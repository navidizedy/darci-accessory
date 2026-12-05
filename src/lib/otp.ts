import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * لایه‌ی دیتابیسی کد یکبارمصرف (OTP). همه‌ی عملیات حساس «اتمیک» و در سطح PostgreSQL تضمین می‌شوند:
 *
 * - otp_codes.phone یکتا (Unique) است؛ هر شماره حداکثر یک کد فعال دارد.
 * - صدور: INSERT ... ON CONFLICT DO UPDATE ... WHERE (فقط اگر کد قبلی از Cooldown گذشته/منقضی/سوخته باشد) — درخواست‌های
 *   هم‌زمان یک شماره فقط یک کد می‌سازند و بقیه «Cooldown» می‌گیرند (پیامک دوم ارسال نمی‌شود).
 * - تأیید: ابتدا یک «تلاش» به‌صورت اتمیک رزرو می‌شود (UPDATE attempts = attempts + 1 ... WHERE attempts < MAX)؛ پس حتی با
 *   هزار درخواست هم‌زمان حداکثر MAX حدس برای هر کد ممکن است. سپس مصرف کد با DELETE ... RETURNING انجام می‌شود؛
 *   یعنی یک کد درست فقط یک بار (توسط یک درخواست) مصرف می‌شود.
 */

export const OTP_TTL_MS = 2 * 60 * 1000;
export const OTP_COOLDOWN_S = 60;
export const OTP_MAX_ATTEMPTS = 5;

export type IssueResult = { issued: true } | { issued: false; retryIn: number };

/** ساخت/جایگزینی کد این شماره. issued=false یعنی کد معتبری همین الان صادر شده (Cooldown) */
export async function issueOtpCode(phone: string, codeHash: string): Promise<IssueResult> {
  const res = await db.execute<{ id: number }>(sql`
    INSERT INTO otp_codes AS o (phone, code_hash, attempts, expires_at, created_at)
    VALUES (${phone}, ${codeHash}, 0, now() + make_interval(secs => ${OTP_TTL_MS / 1000}), now())
    ON CONFLICT (phone) DO UPDATE SET
      code_hash = EXCLUDED.code_hash,
      attempts = 0,
      expires_at = EXCLUDED.expires_at,
      created_at = EXCLUDED.created_at
    WHERE o.created_at <= now() - make_interval(secs => ${OTP_COOLDOWN_S})
       OR o.expires_at <= now()
       OR o.attempts >= ${OTP_MAX_ATTEMPTS}
    RETURNING o.id
  `);
  if (res.rows.length > 0) return { issued: true };
  return { issued: false, retryIn: await cooldownLeft(phone) };
}

/** ثانیه‌های باقی‌مانده تا امکان ارسال دوباره (حداقل ۱) */
export async function cooldownLeft(phone: string): Promise<number> {
  const res = await db.execute<{ left: number }>(sql`
    SELECT ceil(${OTP_COOLDOWN_S} - extract(epoch FROM (now() - created_at)))::int AS left
    FROM otp_codes WHERE phone = ${phone}
  `);
  return Math.max(1, Math.min(OTP_COOLDOWN_S, Number(res.rows[0]?.left ?? OTP_COOLDOWN_S)));
}

/** آیا همین الان کد معتبر و در Cooldown برای این شماره وجود دارد؟ (فقط برای پاسخ سریع؛ دروازه‌ی اصلی issueOtpCode است) */
export async function activeCooldown(phone: string): Promise<number | null> {
  const res = await db.execute<{ left: number }>(sql`
    SELECT ceil(${OTP_COOLDOWN_S} - extract(epoch FROM (now() - created_at)))::int AS left
    FROM otp_codes
    WHERE phone = ${phone}
      AND created_at > now() - make_interval(secs => ${OTP_COOLDOWN_S})
      AND expires_at > now()
      AND attempts < ${OTP_MAX_ATTEMPTS}
  `);
  return res.rows[0] ? Math.max(1, Number(res.rows[0].left)) : null;
}

/** حذف کدی که ارسال پیامکش قطعاً ناموفق بوده (فقط همان کد؛ اگر کد جدیدتری صادر شده باشد دست‌نخورده می‌ماند) */
export async function discardOtpCode(phone: string, codeHash: string): Promise<void> {
  await db.execute(sql`DELETE FROM otp_codes WHERE phone = ${phone} AND code_hash = ${codeHash}`);
}

export type VerifyOutcome =
  | { ok: true }
  | { ok: false; reason: "none" | "locked" | "wrong"; attemptsLeft: number };

/**
 * بررسی کد با رزرو اتمیک تلاش. compare(storedHash) باید مقایسه‌ی ثابت‌زمان انجام دهد.
 * none  = کدی نیست/منقضی یا قبلاً مصرف شده
 * locked = سقف تلاش‌های این کد پر شده
 */
export async function verifyAndConsumeOtp(phone: string, compare: (storedHash: string) => boolean): Promise<VerifyOutcome> {
  const reserved = await db.execute<{ id: number; code_hash: string; attempts: number }>(sql`
    UPDATE otp_codes SET attempts = attempts + 1
    WHERE phone = ${phone} AND expires_at > now() AND attempts < ${OTP_MAX_ATTEMPTS}
    RETURNING id, code_hash, attempts
  `);
  const row = reserved.rows[0];
  if (!row) {
    const st = await db.execute<{ locked: boolean }>(sql`
      SELECT (attempts >= ${OTP_MAX_ATTEMPTS}) AS locked FROM otp_codes WHERE phone = ${phone} AND expires_at > now()
    `);
    return st.rows[0]?.locked ? { ok: false, reason: "locked", attemptsLeft: 0 } : { ok: false, reason: "none", attemptsLeft: 0 };
  }
  if (!compare(row.code_hash)) {
    return { ok: false, reason: "wrong", attemptsLeft: Math.max(0, OTP_MAX_ATTEMPTS - Number(row.attempts)) };
  }
  // مصرف اتمیک: فقط یک درخواست می‌تواند این ردیف را حذف کند
  const used = await db.execute(sql`DELETE FROM otp_codes WHERE id = ${row.id} AND code_hash = ${row.code_hash} AND expires_at > now() RETURNING id`);
  if (used.rows.length === 0) return { ok: false, reason: "none", attemptsLeft: 0 };
  return { ok: true };
}

/** پاک‌کردن کدهای منقضی (نگهداری جدول کوچک) */
export async function purgeExpiredOtps(): Promise<void> {
  await db.execute(sql`DELETE FROM otp_codes WHERE expires_at < now() - interval '10 minutes'`);
}
