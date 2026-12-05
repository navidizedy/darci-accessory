/**
 * محافظ‌های سطح دیتابیس برای نقش‌ها و Audit Log (آخرین خط دفاعی، مستقل از کد برنامه).
 * همین دستورات در migration پایه‌ی drizzle/0000_init.sql هم هست ؛ هنگام بالا آمدن سرور هم به‌صورت
 * idempotent اجرا می‌شود تا حتی با db:push هم تریگرها حتماً وجود داشته باشند.
 *
 * مجوز تغییر نقش از طریق تنظیم موقتِ تراکنش (set_config 'app.role_authority') داده می‌شود:
 *   super_admin → فقط مالک سیستم (ساخت/ارتقا/لغو دسترسی/مسدودسازی مدیران)
 *   bootstrap   → فقط راه‌اندازی اولیه‌ی سرور (ساخت مالک)
 */
export const DB_GUARD_STATEMENTS: string[] = [
  `CREATE OR REPLACE FUNCTION users_guard() RETURNS trigger AS $fn$
DECLARE
  auth text := coalesce(current_setting('app.role_authority', true), '');
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'super_admin' THEN
      RAISE EXCEPTION 'SUPER_ADMIN_PROTECTED: super admin cannot be deleted' USING ERRCODE = '42501';
    END IF;
    IF OLD.role = 'admin' AND auth NOT IN ('super_admin', 'bootstrap') THEN
      RAISE EXCEPTION 'ROLE_FORBIDDEN: only super admin can delete admins' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role = 'super_admin' AND auth <> 'bootstrap' THEN
      RAISE EXCEPTION 'ROLE_FORBIDDEN: super admin can only be created during initial setup' USING ERRCODE = '42501';
    END IF;
    IF NEW.role = 'admin' AND auth NOT IN ('super_admin', 'bootstrap') THEN
      RAISE EXCEPTION 'ROLE_FORBIDDEN: only super admin can create admins' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF OLD.role = 'super_admin' THEN
      RAISE EXCEPTION 'SUPER_ADMIN_PROTECTED: super admin role cannot be changed' USING ERRCODE = '42501';
    END IF;
    IF NEW.role = 'super_admin' AND auth <> 'bootstrap' THEN
      RAISE EXCEPTION 'ROLE_FORBIDDEN: nobody can be promoted to super admin' USING ERRCODE = '42501';
    END IF;
    IF auth NOT IN ('super_admin', 'bootstrap') THEN
      RAISE EXCEPTION 'ROLE_FORBIDDEN: only super admin can change roles' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.is_blocked IS DISTINCT FROM OLD.is_blocked THEN
    IF OLD.role = 'super_admin' AND NEW.is_blocked THEN
      RAISE EXCEPTION 'SUPER_ADMIN_PROTECTED: super admin cannot be blocked' USING ERRCODE = '42501';
    END IF;
    IF OLD.role = 'admin' AND auth NOT IN ('super_admin', 'bootstrap') THEN
      RAISE EXCEPTION 'ROLE_FORBIDDEN: only super admin can block or unblock admins' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END
$fn$ LANGUAGE plpgsql`,
  `DROP TRIGGER IF EXISTS users_guard_trg ON users`,
  `CREATE TRIGGER users_guard_trg BEFORE INSERT OR UPDATE OR DELETE ON users FOR EACH ROW EXECUTE FUNCTION users_guard()`,
  `CREATE OR REPLACE FUNCTION audit_logs_immutable() RETURNS trigger AS $fn$
BEGIN
  RAISE EXCEPTION 'AUDIT_LOG_IMMUTABLE: audit log is append-only' USING ERRCODE = '42501';
END
$fn$ LANGUAGE plpgsql`,
  `DROP TRIGGER IF EXISTS audit_logs_immutable_trg ON audit_logs`,
  `CREATE TRIGGER audit_logs_immutable_trg BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable()`,
];
