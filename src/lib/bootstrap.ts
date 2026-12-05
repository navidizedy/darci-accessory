import { eq, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { systemState, users } from "@/db/schema";
import { DB_GUARD_STATEMENTS } from "@/db/guards";
import { hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { grantRoleAuthority } from "@/lib/staff";
import { kickSmsQueue } from "@/lib/sms-campaign";
import { expireUnpaidOrders, gatewayEnabled } from "@/lib/payment";

/**
 * راه‌اندازی اولیه‌ی سرور (یک بار هنگام بالا آمدن، از instrumentation.ts):
 * ۱) محافظ‌های دیتابیس (تریگرهای نقش‌ها و Audit Log) تضمین می‌شود.
 * ۲) مالک سیستم (Super Admin) فقط «یک بار» از روی ADMIN_PHONE ساخته می‌شود؛
 *    پس از آن با هر ری‌استارت یا تغییر env هیچ حسابی ساخته یا تغییر داده نمی‌شود.
 * ۳) در صورت اتصال درگاه پرداخت، سفارش‌های پرداخت‌نشده‌ی قدیمی به‌صورت دوره‌ای منقضی می‌شوند.
 * دیتابیس خالی هم مشکلی ندارد؛ سایت بدون هیچ داده‌ای بالا می‌آید.
 */
export async function bootstrap() {
  try {
    await ensureDbGuards();
    await ensureOwner();
    await migrateLegacyCancelData();
  } catch (e) {
    console.error("[bootstrap] راه‌اندازی اولیه ناموفق بود (آیا migration اجرا شده است؟):", e instanceof Error ? e.message : e);
  }

  // صف پیامک بدون Worker مستقل: تایمر داخل همین سرور وب. ارسال‌های گروهیِ نیمه‌کاره (حتی پس از ری‌استارت) از دیتابیس ادامه پیدا می‌کنند؛
  // پیامک‌هایی که وسط ارسال قطع شده‌اند «نامشخص» می‌شوند و بدون بررسی گزارش sms.ir دوباره ارسال نمی‌شوند.
  // قفل‌های PostgreSQL (advisory lock / SKIP LOCKED) اجرای هم‌زمان چند Instance را بی‌خطر می‌کند.
  const tick = () => kickSmsQueue();
  const smsTimer = setInterval(tick, 15_000);
  smsTimer.unref?.();
  tick();

  if (gatewayEnabled()) {
    const run = () => expireUnpaidOrders().catch((e) => console.error("[payment] expire job failed:", e instanceof Error ? e.message : e));
    const timer = setInterval(run, 5 * 60 * 1000);
    timer.unref?.();
    void run();
  }
}

/**
 * فروشگاه قابلیت «لغو سفارش» ندارد. داده‌های قدیمی که قبلاً با وضعیت لغو ثبت شده‌اند به وضعیت‌های فعلی برمی‌گردند
 * (idempotent؛ در اجراهای بعدی هیچ ردیفی تغییر نمی‌کند).
 */
async function migrateLegacyCancelData() {
  await db.execute(sql`update orders set status = case when payment_status = 'paid' then 'processing' else 'pending' end where status = 'cancelled'`);
  await db.execute(sql`update stock_movements set type = 'release' where type = 'cancel'`);
}

/** تریگرها idempotent ساخته می‌شوند (تابع همیشه به‌روز می‌شود؛ تریگر فقط اگر نبود ساخته می‌شود) */
async function ensureDbGuards() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(727002)");
    for (const stmt of DB_GUARD_STATEMENTS) {
      if (/^\s*DROP TRIGGER/i.test(stmt)) continue;
      const m = /^\s*CREATE TRIGGER (\w+)/i.exec(stmt);
      if (m) {
        const { rowCount } = await client.query("SELECT 1 FROM pg_trigger WHERE tgname = $1 AND NOT tgisinternal", [m[1]]);
        if (rowCount) continue;
      }
      await client.query(stmt);
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

const OWNER_FLAG = "owner_initialized";

async function ensureOwner() {
  await db.transaction(async (tx) => {
    // قفل سراسری: حتی با چند نمونه‌ی همزمان از سرور فقط یک مالک ساخته می‌شود
    await tx.execute(sql`select pg_advisory_xact_lock(727001)`);

    const [flag] = await tx.select().from(systemState).where(eq(systemState.key, OWNER_FLAG)).limit(1);
    if (flag) return;

    const [owner] = await tx.select({ id: users.id }).from(users).where(eq(users.role, "super_admin")).limit(1);
    if (owner) {
      await tx.insert(systemState).values({ key: OWNER_FLAG, value: String(owner.id) }).onConflictDoNothing();
      return;
    }

    const phone = (process.env.ADMIN_PHONE ?? "").trim();
    if (!/^09\d{9}$/.test(phone)) {
      console.warn("[bootstrap] مالک سیستم هنوز ساخته نشده است؛ ADMIN_PHONE را (با فرمت 09xxxxxxxxx) در تنظیمات سرور قرار دهید.");
      return;
    }
    const rawPass = process.env.ADMIN_PASSWORD ?? "";
    const password = rawPass.length >= 8 ? rawPass : "";
    if (rawPass && !password) console.warn("[bootstrap] ADMIN_PASSWORD کوتاه‌تر از ۸ کاراکتر است و نادیده گرفته شد؛ مالک با کد پیامکی وارد می‌شود.");

    await grantRoleAuthority(tx, "bootstrap");
    const [existing] = await tx.select().from(users).where(eq(users.phone, phone)).for("update").limit(1);
    const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.username, "admin")).limit(1);
    let ownerId: number;
    let name: string;
    if (existing) {
      const username = existing.username ?? (taken ? null : "admin");
      const setPassword = !!password && !existing.passwordHash && !!username;
      // اطلاعات و سفارش‌های حساب موجود حفظ می‌شود؛ فقط نقش مالک داده می‌شود
      await tx
        .update(users)
        .set({
          role: "super_admin",
          isBlocked: false,
          sessionVersion: sql`${users.sessionVersion} + 1`,
          ...(setPassword ? { passwordHash: hashPassword(password), username } : {}),
        })
        .where(eq(users.id, existing.id));
      ownerId = existing.id;
      name = existing.name;
    } else {
      name = "مالک فروشگاه";
      const [row] = await tx
        .insert(users)
        .values({ name, phone, username: taken ? null : "admin", passwordHash: password ? hashPassword(password) : null, role: "super_admin" })
        .returning({ id: users.id });
      ownerId = row.id;
    }
    await tx.insert(systemState).values({ key: OWNER_FLAG, value: String(ownerId) });
    await logAudit(tx, null, { action: "owner.bootstrap", targetType: "user", targetId: ownerId, targetLabel: name, details: { existingAccount: !!existing } });
    console.log(`[bootstrap] مالک سیستم برای ${phone} ساخته شد.`);
  });
}
