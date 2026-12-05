"use server";

import crypto from "node:crypto";
import { and, eq, gt, ne, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { smsLogs, users } from "@/db/schema";
import {
  createSession,
  destroySession,
  getSessionUser,
  hashPassword,
  rateLimit,
  rateLimitAll,
  rateLimitBlocked,
  sessionSecret,
  verifyPassword,
} from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { logAuditSafe } from "@/lib/audit";
import { OTP_COOLDOWN_S, activeCooldown, discardOtpCode, issueOtpCode, purgeExpiredOtps, verifyAndConsumeOtp } from "@/lib/otp";
import { sendOtpSms } from "@/lib/sms";
import { Check, cleanLine, cleanPhone, digitsOnly, field, type ActionState } from "@/lib/validation";

const safeNext = (n: FormDataEntryValue | null) => {
  const s = String(n ?? "");
  return s.startsWith("/") && !s.startsWith("//") && !s.includes("\\") ? s : "";
};

const hashCode = (phone: string, code: string) =>
  crypto.createHmac("sha256", sessionSecret()).update(`${phone}:${code}`).digest("hex");

export type OtpState =
  | null
  | { ok: boolean; step?: "phone" | "code"; phone?: string; message?: string; errors?: Record<string, string>; retryIn?: number };

/* ---- محدودیت‌های ارسال کد ورود (جلوگیری از سوءاستفاده و تمام شدن اعتبار پنل پیامک) ----
 * همه‌ی شمارنده‌ها در PostgreSQL (جدول rate_limits) نگهداری می‌شوند؛ با ری‌استارت/چند Instance از بین نمی‌روند. */
/** هر شماره: حداکثر ۳ ارسال در ۱۰ دقیقه و ۱۰ ارسال در شبانه‌روز */
const OTP_PHONE_LIMITS = [{ n: 3, ms: 10 * 60 * 1000 }, { n: 10, ms: 24 * 60 * 60 * 1000 }];
/** تلاش‌های «ناموفق» تأیید کد: هر شماره ۱۰ مورد در ۱۰ دقیقه (علاوه بر سقف ۵ تلاش برای هر کد در دیتابیس) */
const OTP_VERIFY_FAIL_PHONE = { n: 10, ms: 10 * 60 * 1000 };
/** سقف کل سایت (همه‌ی کاربران) — قابل تغییر با OTP_HOURLY_LIMIT و OTP_DAILY_LIMIT در .env */
const envLimit = (name: string, def: number) => {
  const v = Number(process.env[name]);
  return Number.isInteger(v) && v > 0 ? v : def;
};
const OTP_GLOBAL_HOURLY = () => envLimit("OTP_HOURLY_LIMIT", 120);
const OTP_GLOBAL_DAILY = () => envLimit("OTP_DAILY_LIMIT", 600);

export async function requestOtp(_p: OtpState, fd: FormData): Promise<OtpState> {
  const c = new Check();
  const phone = cleanPhone(field(fd, "phone"));
  c.phone("phone", phone);
  if (!c.ok) return { ok: false, step: "phone", message: c.result()?.message, errors: c.errors };
  // درخواست‌های هم‌زمان یک شماره در سطح PostgreSQL (upsert اتمیک روی otp_codes.phone) هماهنگ می‌شوند؛ نیازی به حافظه‌ی پروسه نیست
  return issueOtp(phone);
}

async function issueOtp(phone: string): Promise<OtpState> {
  const [blocked] = await db.select({ b: users.isBlocked }).from(users).where(eq(users.phone, phone)).limit(1);
  if (blocked?.b) return { ok: false, step: "phone", message: "حساب شما مسدود شده است." };

  // اگر همین الان یک کد معتبر برای این شماره ارسال شده، پیامک تازه‌ای نفرستیم (مثلاً بعد از «ویرایش شماره» یا کلیک دوباره)؛ همان کد معتبر است
  const cooling = await activeCooldown(phone);
  if (cooling !== null) return { ok: true, step: "code", phone, retryIn: cooling };

  const allowed = await rateLimitAll(
    OTP_PHONE_LIMITS.map((l, i) => ({ key: `otp:${i}:${phone}`, limit: l.n, windowMs: l.ms })),
  );
  if (!allowed) return { ok: false, step: "phone", message: "تعداد درخواست کد بیش از حد مجاز است. بعداً دوباره تلاش کنید یا با رمز عبور وارد شوید." };

  // سقف کل سایت؛ در برابر حمله‌ی چندشماره‌ای/چند‌IP، اعتبار پنل پیامکی را حفظ می‌کند
  const [g] = await db
    .select({
      hour: sql<number>`count(*) filter (where ${smsLogs.createdAt} > now() - interval '1 hour')`.mapWith(Number),
      day: sql<number>`count(*)`.mapWith(Number),
    })
    .from(smsLogs)
    .where(and(eq(smsLogs.kind, "otp"), gt(smsLogs.createdAt, sql`now() - interval '24 hours'`)));
  if (g.hour >= OTP_GLOBAL_HOURLY() || g.day >= OTP_GLOBAL_DAILY()) {
    console.error("[otp] سقف کل ارسال کد ورود پر شد؛ ارسال متوقف است.", g);
    return { ok: false, step: "phone", message: "ارسال کد ورود موقتاً در دسترس نیست. با رمز عبور وارد شوید یا بعداً دوباره تلاش کنید." };
  }

  const code = String(crypto.randomInt(10000, 100000));
  const codeHash = hashCode(phone, code);
  // دروازه‌ی اتمیک: اگر درخواست هم‌زمان دیگری همین الان کد ساخته باشد، این درخواست پیامک نمی‌فرستد
  const issued = await issueOtpCode(phone, codeHash);
  if (!issued.issued) return { ok: true, step: "code", phone, retryIn: issued.retryIn };
  void purgeExpiredOtps().catch(() => {});

  const outcome = await sendOtpSms(phone, code);
  if (outcome === "failed") {
    await discardOtpCode(phone, codeHash);
    return { ok: false, step: "phone", message: "ارسال پیامک انجام نشد. بعداً دوباره تلاش کنید یا با رمز عبور وارد شوید." };
  }
  if (outcome === "unknown") {
    // نتیجه‌ی ارسال نامشخص است (مثلاً Timeout): ممکن است پیامک رسیده باشد؛ کد معتبر می‌ماند و فوراً دوباره پیامک نمی‌شود
    return { ok: true, step: "code", phone, retryIn: OTP_COOLDOWN_S, message: "اگر پیامک دریافت نکردید، پس از پایان زمان‌سنج دوباره کد بگیرید یا با رمز عبور وارد شوید." };
  }
  return { ok: true, step: "code", phone, retryIn: OTP_COOLDOWN_S };
}

export async function verifyOtp(_p: OtpState, fd: FormData): Promise<OtpState> {
  const phone = cleanPhone(field(fd, "phone"));
  const code = digitsOnly(field(fd, "code"));
  if (!/^09\d{9}$/.test(phone)) return { ok: false, step: "phone", message: "شماره موبایل نامعتبر است." };
  if (!/^\d{5}$/.test(code)) return { ok: false, step: "code", phone, message: "کد تأیید ۵ رقمی است." };

  const tooMany = { ok: false, step: "code", phone, message: "تلاش‌های ناموفق زیاد بود. بعداً دوباره امتحان کنید." } as const;
  if (await rateLimitBlocked(`otpv-fail:${phone}`, OTP_VERIFY_FAIL_PHONE.n)) return tooMany;

  // رزرو اتمیک تلاش + مصرف اتمیک کد (DELETE ... RETURNING)؛ یک کد فقط یک بار و حداکثر ۵ حدس مجاز است
  const expected = hashCode(phone, code);
  const result = await verifyAndConsumeOtp(phone, (stored) => {
    const a = Buffer.from(stored);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
  if (!result.ok) {
    await rateLimit(`otpv-fail:${phone}`, OTP_VERIFY_FAIL_PHONE.n, OTP_VERIFY_FAIL_PHONE.ms);
    if (result.reason === "wrong") return { ok: false, step: "code", phone, message: "کد واردشده اشتباه است." };
    if (result.reason === "locked") return { ok: false, step: "code", phone, message: "تعداد تلاش‌ها بیش از حد مجاز بود. کد جدید دریافت کنید." };
    return { ok: false, step: "code", phone, message: "کد منقضی شده است. کد جدید دریافت کنید." };
  }

  let [u] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
  if (!u) {
    await db.insert(users).values({ name: "کاربر", phone }).onConflictDoNothing();
    [u] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
  }
  if (u.isBlocked) return { ok: false, step: "phone", message: "حساب شما مسدود شده است." };
  await createSession(u.id);
  if (isStaff(u.role)) await logAuditSafe(u, { action: "auth.login", targetType: "user", targetId: u.id, targetLabel: u.name });
  redirect(isStaff(u.role) ? "/admin" : safeNext(fd.get("next")) || "/panel");
}

export async function passwordLogin(_p: ActionState, fd: FormData): Promise<ActionState> {
  const c = new Check();
  const identifier = c.keep("identifier", cleanLine(field(fd, "identifier"), 60));
  const password = field(fd, "password");
  if (!identifier) c.fail("identifier", "نام کاربری یا شماره موبایل را وارد کنید.");
  if (!password) c.fail("password", "رمز عبور را وارد کنید.");
  else if (password.length > 128) c.fail("password", "رمز عبور نامعتبر است.");
  if (!c.ok) return c.result();

  const asPhone = cleanPhone(identifier);
  if (!(await rateLimit(`login:${identifier.toLowerCase()}`, 8, 10 * 60 * 1000)))
    return { ok: false, message: "تلاش‌های ناموفق زیاد بود. ۱۰ دقیقه بعد دوباره امتحان کنید.", values: c.values };
  const [u] = /^09\d{9}$/.test(asPhone)
    ? await db.select().from(users).where(eq(users.phone, asPhone)).limit(1)
    : await db.select().from(users).where(eq(users.username, identifier.toLowerCase())).limit(1);
  // مقایسهٔ ثابت‌زمان حتی وقتی کاربر وجود ندارد
  const ok = u ? verifyPassword(password, u.passwordHash) : verifyPassword(password, "00:00");
  if (!u || !ok)
    return { ok: false, message: "اطلاعات ورود اشتباه است. اگر رمز ندارید با کد یکبارمصرف وارد شوید.", values: c.values };
  if (u.isBlocked) return { ok: false, message: "حساب شما مسدود شده است.", values: c.values };
  await createSession(u.id);
  if (isStaff(u.role)) await logAuditSafe(u, { action: "auth.login", targetType: "user", targetId: u.id, targetLabel: u.name });
  redirect(isStaff(u.role) ? "/admin" : safeNext(fd.get("next")) || "/panel");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

function validNationalCode(c: string) {
  if (!/^\d{10}$/.test(c) || /^(\d)\1{9}$/.test(c)) return false;
  const sum = c.slice(0, 9).split("").reduce((a, d, i) => a + Number(d) * (10 - i), 0);
  const r = sum % 11;
  const check = Number(c[9]);
  return r < 2 ? check === r : check === 11 - r;
}

export async function updateProfile(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await getSessionUser();
  if (!me) return { ok: false, message: "ابتدا وارد شوید." };
  const c = new Check();
  const name = c.keep("name", cleanLine(field(fd, "name"), 60));
  const email = c.keep("email", cleanLine(field(fd, "email"), 120).toLowerCase());
  const username = c.keep("username", cleanLine(field(fd, "username"), 30).toLowerCase());
  const nationalCode = c.keep("nationalCode", digitsOnly(field(fd, "nationalCode")).slice(0, 10));
  const by = c.keep("birthY", digitsOnly(field(fd, "birthY")).slice(0, 4));
  const bm = c.keep("birthM", digitsOnly(field(fd, "birthM")).slice(0, 2));
  const bd = c.keep("birthD", digitsOnly(field(fd, "birthD")).slice(0, 2));
  const password = field(fd, "password");
  const smsOptOut = fd.get("smsOptOut") === "on";
  // نام اختیاری است؛ اگر خالی بماند نام فعلی حفظ می‌شود (تا ذخیره عکس پروفایل با فیلدهای خالی هم کار کند)
  if (name) c.personName("name", name);
  c.email("email", email);
  if (nationalCode && !validNationalCode(nationalCode)) c.fail("nationalCode", "کد ملی واردشده معتبر نیست.");
  let birthDate: string | null = null;
  if (by || bm || bd) {
    const y = Number(by), m = Number(bm), d = Number(bd);
    if (!by || !bm || !bd || y < 1300 || y > 1420 || m < 1 || m > 12 || d < 1 || d > (m <= 6 ? 31 : 30))
      c.fail("birthDate", "تاریخ تولد را کامل و درست انتخاب کنید.");
    else birthDate = `${y}/${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}`;
  }
  if (username && !/^[a-z][a-z0-9_]{3,29}$/.test(username))
    c.fail("username", "نام کاربری باید با حرف لاتین شروع شود و ۴ تا ۳۰ حرف لاتین، عدد یا _ باشد.");
  if (password) c.newPassword("password", password, "رمز جدید");
  if (password && !username && !me.username) c.fail("username", "برای تعیین رمز، نام کاربری هم انتخاب کنید.");
  if (!c.ok) return c.result();
  if (username) {
    const [dup] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.username, username), ne(users.id, me.id)))
      .limit(1);
    if (dup) return { ok: false, message: "این نام کاربری قبلاً گرفته شده است.", errors: { username: "این نام کاربری قبلاً گرفته شده است." }, values: c.values };
  }
  const next = {
    name: name || me.name,
    email: email || null,
    username: username || me.username || null,
    nationalCode: nationalCode || null,
    birthDate,
    smsOptOut,
  };
  // اگر هیچ چیزی نسبت به اطلاعات فعلی تغییر نکرده، چیزی ذخیره نمی‌شود
  const unchanged =
    !password &&
    next.name === me.name &&
    next.email === (me.email || null) &&
    next.username === (me.username || null) &&
    next.nationalCode === (me.nationalCode || null) &&
    next.birthDate === (me.birthDate || null) &&
    next.smsOptOut === me.smsOptOut;
  if (unchanged) return { ok: false, message: "تغییری برای ذخیره وجود ندارد.", values: c.values };
  await db
    .update(users)
    .set({
      ...next,
      ...(password ? { passwordHash: hashPassword(password) } : {}),
    })
    .where(eq(users.id, me.id));
  revalidatePath("/panel", "layout");
  return { ok: true, message: "اطلاعات شما به‌روزرسانی شد.", values: c.values };
}
