/**
 * اتصال به پنل پیامکی sms.ir (تنها نقطه‌ی ارتباط با سرویس).
 *
 * تنظیمات (در .env یا تنظیمات سرور):
 *   SMSIR_API_KEY            کلید وب‌سرویس (الزامی)
 *   SMSIR_OTP_TEMPLATE_ID    شناسه‌ی قالب «کد ورود»          (مثلاً: کد ورود شما: #CODE#)
 *   SMSIR_ORDER_TEMPLATE_ID  شناسه‌ی قالب «ثبت/پرداخت سفارش» (مثلاً: #NAME# عزیز سفارش #ORDER# ثبت شد)
 *   SMSIR_TIMEOUT_MS         (اختیاری) مهلت هر درخواست به sms.ir به میلی‌ثانیه (پیش‌فرض ۱۲۰۰۰)
 *   SMSIR_BASE_URL           (اختیاری، فقط تست) آدرس پایه‌ی شبیه‌ساز sms.ir
 *   SMSIR_LINE_NUMBER        شماره‌ی خط ارسال (برای «ارسال گروهی» و «موجود شد» الزامی است؛ گزارش پیامک‌های دریافتی هم از آن استفاده می‌کند)
 *
 * کد ورود و پیامک سفارش با «قالب» (VERIFY) ارسال می‌شوند؛ قالب را خودتان در پنل sms.ir می‌سازید و
 * پارامترهای آن (#CODE# و #NAME# و …) خودکار پر می‌شود (جدول متغیرها در lib/sms-vars.ts).
 * ارسال گروهی (کد تخفیف، «موجود شد» و …) بدون قالب و با متد /v1/send/bulk انجام می‌شود (sendBulkSms در همین فایل
 * و کمپین‌ها در lib/sms-campaign.ts).
 *
 * مستندات: https://app.sms.ir/developer/help
 */
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { smsLogs, type SmsStatus } from "@/db/schema";
import { formatDate, formatPrice } from "@/lib/format";
import { siteUrl } from "@/lib/site";
import { SMS_PARAM_MAX, VAR_ALIASES, normalizeParamName, type VarKey } from "@/lib/sms-vars";

/** آدرس پایه‌ی وب‌سرویس (فقط برای تست/Sandbox قابل تغییر است) */
const baseUrl = () => (process.env.SMSIR_BASE_URL ?? "").trim().replace(/\/+$/, "") || "https://api.sms.ir";
/** مهلت پیش‌فرض هر درخواست به sms.ir (میلی‌ثانیه)؛ قابل تغییر با SMSIR_TIMEOUT_MS */
const defaultTimeoutMs = () => {
  const n = Number(process.env.SMSIR_TIMEOUT_MS);
  return Number.isFinite(n) && n >= 50 ? n : 12_000;
};
/** مدت قفل پردازش یک پیامک؛ باید از بلندترین Timeout درخواست بیشتر باشد */
export const SMS_LOCK_SECONDS = 150;

export const smsApiKey = () => (process.env.SMSIR_API_KEY ?? "").trim();
export const smsApiConfigured = () => !!smsApiKey();
export const smsLineNumber = () => Number(process.env.SMSIR_LINE_NUMBER) || 0;

export function envTemplateId(name: "SMSIR_OTP_TEMPLATE_ID" | "SMSIR_ORDER_TEMPLATE_ID"): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** برای سازگاری با کد قبلی: ورود با کد پیامکی فعال است؟ */
export function smsConfigured(): boolean {
  return smsApiConfigured() && envTemplateId("SMSIR_OTP_TEMPLATE_ID") > 0;
}

/* ---------------------------------------------------------------- HTTP ---------------------------------------------------------------- */

const STATUS_FA: Record<number, string> = {
  10: "کلید وب‌سرویس (SMSIR_API_KEY) نامعتبر است.",
  11: "کلید وب‌سرویس غیرفعال است.",
  12: "کلید وب‌سرویس به IP تعریف‌شده محدود است؛ IP سرور را در پنل sms.ir مجاز کنید.",
  13: "حساب کاربری sms.ir غیرفعال است.",
  14: "حساب کاربری sms.ir در حالت تعلیق است.",
  15: "برای استفاده از وب‌سرویس باید پلن sms.ir ارتقا یابد.",
  16: "مقدار یکی از پارامترهای ارسالی نادرست است.",
  20: "تعداد درخواست‌ها از حد مجاز sms.ir بیشتر شد.",
  101: "شماره‌ی خط نامعتبر است.",
  102: "اعتبار پنل sms.ir کافی نیست.",
  103: "متن پیام خالی است.",
  104: "شماره‌ی موبایل نامعتبر است.",
  113: "قالب یافت نشد (شناسه‌ی قالب را بررسی کنید).",
  119: "برای قالب شخصی‌سازی‌شده باید پلن sms.ir ارتقا یابد.",
  124: "پلن/قالب شما فقط اجازه‌ی ارسال پیامک OTP را می‌دهد و این قالب از نوع OTP شناخته نشده است.",
};
/** خطاهایی که ادامه‌ی ارسال گروهی را بی‌فایده می‌کنند (کلید، اعتبار، قالب، پلن) */
const FATAL = new Set([10, 11, 12, 13, 14, 15, 102, 113, 119, 124]);

/**
 * unknown=true یعنی «نتیجه‌ی ارسال نامشخص است»: درخواست POST به sms.ir رفته اما پاسخ قطعی نرسیده (Timeout، قطع اتصال، خطای ۵xx
 * یا پاسخ نامعتبر). ممکن است sms.ir پیامک را پذیرفته باشد؛ پس نباید بدون بررسی وضعیت دوباره ارسال شود.
 */
export type Res<T> = { ok: true; data: T } | { ok: false; error: string; code: number; fatal: boolean; unknown?: boolean };

type Envelope = { status?: number; message?: string; data?: unknown };

async function call<T>(
  path: string,
  opts: { method?: "GET" | "POST"; body?: unknown; query?: Record<string, string | number | undefined>; timeoutMs?: number } = {},
): Promise<Res<T>> {
  const key = smsApiKey();
  if (!key) return { ok: false, error: "SMSIR_API_KEY تنظیم نشده است.", code: -1, fatal: true };
  const isPost = opts.method === "POST";
  const qs = Object.entries(opts.query ?? {})
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  const url = `${baseUrl()}${path}${qs ? `?${qs}` : ""}`;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: opts.method ?? "GET",
        headers: {
          "x-api-key": key,
          Accept: "application/json",
          ...(opts.body ? { "Content-Type": "application/json" } : {}),
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(opts.timeoutMs ?? defaultTimeoutMs()),
      });
      const j = (await res.json().catch(() => null)) as Envelope | null;
      const code = typeof j?.status === "number" ? j.status : null;
      // محدودیت نرخ sms.ir: پیامک قطعاً پذیرفته نشده؛ تکرار امن است
      if (code === 20 || res.status === 429) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      // خطای سمت سرور/پروکسی روی «ارسال»: نتیجه نامشخص است (ممکن است پیامک پذیرفته شده باشد)
      if (isPost && res.status >= 500) {
        console.error("[sms] ambiguous server error:", path, res.status);
        return { ok: false, error: "پاسخ نامعتبر از sms.ir؛ وضعیت ارسال نامشخص است.", code: res.status, fatal: false, unknown: true };
      }
      // پاسخ موفق HTTP ولی بدون بدنه‌ی قابل فهم: تأیید قطعی وجود ندارد
      if (code === null && res.ok) {
        return { ok: false, error: "پاسخ نامعتبر از sms.ir؛ وضعیت ارسال نامشخص است.", code: -6, fatal: false, unknown: isPost };
      }
      const status = code ?? res.status;
      if (res.ok && status === 1) return { ok: true, data: j?.data as T };
      const fatal = FATAL.has(status) || res.status === 401 || res.status === 403;
      const error = STATUS_FA[status] ?? (res.status === 401 || res.status === 403 ? STATUS_FA[10] : j?.message || `خطای sms.ir (کد ${status})`);
      return { ok: false, error, code: status, fatal, unknown: false };
    } catch (e) {
      // ⚠️ خطای شبکه/تایم‌اوت در «ارسال» (POST): ممکن است sms.ir پیامک را پذیرفته و فقط پاسخ نرسیده باشد؛
      // تکرار خودکار درخواست باعث ارسال و کسر اعتبار دوباره می‌شد. بنابراین POST هرگز تکرار نمی‌شود و نتیجه «نامشخص» (unknown)
      // ثبت می‌شود تا فقط پس از بررسی وضعیت، دوباره ارسال شود. فقط درخواست‌های خواندنی (GET) تکرار می‌شوند.
      if (attempt === 2 || isPost) {
        const m = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
        console.error("[sms] request failed:", path, m);
        const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
        return {
          ok: false,
          error: timedOut ? "مهلت پاسخ sms.ir تمام شد." : "اتصال به sms.ir برقرار نشد.",
          code: timedOut ? -7 : -2,
          fatal: false,
          unknown: isPost,
        };
      }
    }
  }
  return { ok: false, error: STATUS_FA[20], code: 20, fatal: false, unknown: false };
}

export const smsGet = <T>(path: string, query?: Record<string, string | number | undefined>) => call<T>(path, { query });

/* -------------------------------------------------------------- templates -------------------------------------------------------------- */

export type SmsTemplate = {
  id: number;
  title: string;
  text: string;
  params: string[];
  type: number | null;
  status: number | null;
  rejectionReason: string;
};

type RawTemplate = {
  id?: number;
  title?: string;
  templateText?: string;
  type?: number;
  status?: number;
  rejectionReason?: string | null;
  parameters?: { name?: string }[] | null;
};

function normalizeTemplate(t: RawTemplate): SmsTemplate | null {
  const id = Number(t.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  const text = String(t.templateText ?? "");
  const names: string[] = [];
  for (const p of t.parameters ?? []) if (p?.name) names.push(String(p.name).replace(/^#|#$/g, ""));
  for (const m of text.matchAll(/#([^#\s]+)#/g)) names.push(m[1]);
  const seen = new Set<string>();
  const params = names.filter((n) => {
    const k = n.toLowerCase();
    if (!n || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return {
    id,
    title: String(t.title ?? ""),
    text,
    params,
    type: typeof t.type === "number" ? t.type : null,
    status: typeof t.status === "number" ? t.status : null,
    rejectionReason: String(t.rejectionReason ?? ""),
  };
}

const TPL_TTL = 2 * 60 * 1000;
const g = globalThis as typeof globalThis & { __smsTplCache?: { at: number; list: SmsTemplate[] } };

/** لیست قالب‌های ساخته‌شده در پنل sms.ir (GET /v1/templates)؛ ۲ دقیقه کش می‌شود */
export async function listTemplates(force = false): Promise<Res<SmsTemplate[]>> {
  const c = g.__smsTplCache;
  if (!force && c && Date.now() - c.at < TPL_TTL) return { ok: true, data: c.list };
  const all: SmsTemplate[] = [];
  const size = 100;
  for (let page = 1; page <= 10; page++) {
    const r = await call<unknown>("/v1/templates", { query: { pageNumber: page, pageSize: size } });
    if (!r.ok) return r;
    const d = r.data as unknown;
    const arr: RawTemplate[] = Array.isArray(d)
      ? d
      : Array.isArray((d as { items?: RawTemplate[] })?.items)
        ? (d as { items: RawTemplate[] }).items
        : Array.isArray((d as { templates?: RawTemplate[] })?.templates)
          ? (d as { templates: RawTemplate[] }).templates
          : [];
    for (const t of arr) {
      const n = normalizeTemplate(t);
      if (n) all.push(n);
    }
    if (arr.length < size) break;
  }
  g.__smsTplCache = { at: Date.now(), list: all };
  return { ok: true, data: all };
}

/** یک قالب با شناسه (ابتدا از کش لیست؛ در صورت نبودن GET /v1/templates/{id}) */
export async function getTemplate(id: number): Promise<Res<SmsTemplate>> {
  const l = await listTemplates();
  if (l.ok) {
    const hit = l.data.find((t) => t.id === id);
    if (hit) return { ok: true, data: hit };
  }
  const r = await call<RawTemplate>(`/v1/templates/${id}`);
  if (!r.ok) return r;
  const n = normalizeTemplate(r.data ?? {});
  return n ? { ok: true, data: n } : { ok: false, error: STATUS_FA[113], code: 113, fatal: true };
}

/** اعتبار پیامکیِ پنل (فقط یک عدد) */
export async function getCredit(): Promise<Res<number>> {
  const r = await call<number>("/v1/credit");
  return r.ok ? { ok: true, data: Number(r.data) || 0 } : r;
}

/* ---------------------------------------------------------------- sending ---------------------------------------------------------------- */
// چرخه‌ی عمر هر پیامک در sms_logs: pending → processing → accepted | failed | unknown (و سپس delivered/failed با گزارش تحویل).
// «accepted» فقط یعنی sms.ir درخواست را پذیرفته؛ تحویل قطعی به گوشی نیست.

export type SmsKind = "otp" | "order" | "stock" | "broadcast" | "buyers" | "test";
export type SmsVars = Partial<Record<VarKey, string | number | null | undefined>>;
export type SmsOutcome = "accepted" | "failed" | "unknown";

/** مقدار متغیرهای خودکار که در همه‌ی پیامک‌ها مشترک‌اند */
function commonVars(): SmsVars {
  let host = siteUrl();
  try {
    host = new URL(siteUrl()).host;
  } catch {}
  return { date: formatDate(new Date()), site: host };
}

/**
 * نام پارامترهای قالب را با مقدارها پر می‌کند: ابتدا مقدارِ دستی (extra، با نام دقیق پارامتر)،
 * سپس متغیر خودکار؛ پارامتری که مقدار ندارد «-» می‌گیرد (sms.ir مقدار خالی را نمی‌پذیرد).
 */
export function buildParameters(names: string[], vars: SmsVars, extra: Record<string, string> = {}) {
  const manual = new Map(Object.entries(extra).map(([k, v]) => [normalizeParamName(k), v]));
  return names.map((name) => {
    const norm = normalizeParamName(name);
    const key = VAR_ALIASES[norm];
    const raw = manual.get(norm) || (key ? vars[key] : "") || "";
    const value = String(raw).replace(/\s+/g, " ").trim().slice(0, SMS_PARAM_MAX) || "-";
    return { name, value };
  });
}

type RowInit = { kind: SmsKind; phone: string; templateId: number | null; campaignId?: number | null; dedupeKey?: string | null };

/**
 * ردیف پیامک را «پیش از تماس با sms.ir» با وضعیت processing ثبت می‌کند (و قفل مهلت‌دار می‌گیرد).
 * اگر dedupeKey قبلاً ثبت شده باشد null برمی‌گردد = ارسال تکراری؛ تضمین در PostgreSQL (ایندکس یکتا).
 */
async function claimRow(r: RowInit): Promise<number | null> {
  const rows = await db
    .insert(smsLogs)
    .values({
      kind: r.kind,
      phone: r.phone,
      templateId: r.templateId,
      campaignId: r.campaignId ?? null,
      dedupeKey: r.dedupeKey ?? null,
      status: "processing",
      attempts: 1,
      lockedUntil: sql`now() + make_interval(secs => ${SMS_LOCK_SECONDS})`,
    })
    .onConflictDoNothing()
    .returning({ id: smsLogs.id });
  return rows[0]?.id ?? null;
}

type Final = { status: SmsStatus; messageId?: string; packId?: string; statusCode?: number | null; error?: string; cost?: number | null };

async function finalizeRow(id: number, f: Final) {
  try {
    await db
      .update(smsLogs)
      .set({
        status: f.status,
        messageId: f.messageId ?? "",
        packId: f.packId ?? "",
        statusCode: f.statusCode ?? null,
        error: (f.error ?? "").slice(0, 300),
        cost: f.cost ?? null,
        lockedUntil: null,
        updatedAt: sql`now()`,
      })
      .where(and(eq(smsLogs.id, id), eq(smsLogs.status, "processing")));
  } catch (e) {
    console.error("[sms] finalize failed:", e instanceof Error ? e.message : e);
  }
}

/** ثبت یک پیامک که اصلاً ارسال نشد (مثلاً کلید API تنظیم نیست) */
async function logFailed(r: RowInit, error: string, code: number | null) {
  try {
    await db
      .insert(smsLogs)
      .values({ kind: r.kind, phone: r.phone, templateId: r.templateId, campaignId: r.campaignId ?? null, dedupeKey: r.dedupeKey ?? null, status: "failed", statusCode: code, error: error.slice(0, 300) })
      .onConflictDoNothing();
  } catch (e) {
    console.error("[sms] log failed:", e instanceof Error ? e.message : e);
  }
}

export type SendResult = { ok: boolean; outcome: SmsOutcome | "duplicate"; messageId: string; error: string; fatal: boolean };

/**
 * ارسال یک پیامک با قالب (VERIFY) به یک شماره و ثبت نتیجه در سوابق.
 * ok=true فقط یعنی sms.ir پذیرفته (accepted). outcome="unknown" یعنی Timeout/نتیجه‌ی نامشخص؛ هیچ تلاش مجددی انجام نمی‌شود.
 * dedupeKey (اختیاری): اگر پیامکی با همین کلید قبلاً ثبت شده باشد، ارسال انجام نمی‌شود (outcome="duplicate").
 */
export async function sendTemplateSms(o: {
  kind: SmsKind;
  phone: string;
  templateId: number;
  vars?: SmsVars;
  extra?: Record<string, string>;
  dedupeKey?: string;
  /** اگر لیست قالب‌ها از sms.ir خوانده نشد، با همین نام پارامترها ارسال می‌شود (برای کد ورود: ["Code"]) */
  fallbackParams?: string[];
}): Promise<SendResult> {
  const init: RowInit = { kind: o.kind, phone: o.phone, templateId: o.templateId, dedupeKey: o.dedupeKey };
  const failure = (error: string, fatal = false): SendResult => ({ ok: false, outcome: "failed", messageId: "", error, fatal });
  if (!smsApiConfigured()) {
    await logFailed(init, "SMSIR_API_KEY تنظیم نشده است.", -1);
    return failure("SMSIR_API_KEY تنظیم نشده است.", true);
  }

  let id: number | null;
  try {
    id = await claimRow(init);
  } catch (e) {
    // بدون ثبت در دیتابیس ارسال نمی‌کنیم (امکان جلوگیری از ارسال تکراری و ردیابی نتیجه وجود ندارد)
    console.error("[sms] claim failed:", e instanceof Error ? e.message : e);
    return failure("ثبت پیامک در دیتابیس ناموفق بود.");
  }
  if (id === null) return { ok: false, outcome: "duplicate", messageId: "", error: "این پیامک قبلاً ثبت شده است.", fatal: false };

  let names: string[];
  const t = await getTemplate(o.templateId);
  if (t.ok) names = t.data.params;
  else if (o.fallbackParams) names = o.fallbackParams;
  else {
    await finalizeRow(id, { status: "failed", statusCode: t.code, error: t.error });
    return failure(t.error, t.fatal);
  }

  const parameters = buildParameters(names, { ...commonVars(), ...o.vars }, o.extra);
  const r = await call<{ messageId?: number; cost?: number }>("/v1/send/verify", {
    method: "POST",
    body: { mobile: o.phone, templateId: o.templateId, parameters },
  });
  if (!r.ok) {
    if (r.unknown) {
      await finalizeRow(id, { status: "unknown", statusCode: r.code, error: r.error });
      return { ok: false, outcome: "unknown", messageId: "", error: r.error, fatal: false };
    }
    await finalizeRow(id, { status: "failed", statusCode: r.code, error: r.error });
    return failure(r.error, r.fatal);
  }
  const messageId = r.data?.messageId != null ? String(r.data.messageId) : "";
  const cost = typeof r.data?.cost === "number" ? r.data.cost : null;
  await finalizeRow(id, { status: "accepted", messageId, statusCode: 1, cost });
  return { ok: true, outcome: "accepted", messageId, error: "", fatal: false };
}

/* ------------------------------------------------------------- bulk sending ------------------------------------------------------------- */

/** حداکثر شماره‌ی مقصد در هر درخواست ارسال گروهی sms.ir */
export const BULK_MAX = 100;
/** حداکثر فاصله‌ی ارسال زمان‌بندی‌شده (روز) */
export const BULK_MAX_SCHEDULE_DAYS = 365;

export type BulkResult =
  | { ok: true; packId: string; messageIds: number[]; cost: number }
  | { ok: false; error: string; code: number; fatal: boolean; unknown: boolean };

/**
 * یک درخواست ارسال گروهی (POST /v1/send/bulk) به حداکثر ۱۰۰ شماره — بدون قالب و بدون هیچ ثبتی در دیتابیس.
 * ثبت وضعیت پیامک‌ها با فراخواننده است (sendBulkSms یا صف کمپین در sms-campaign.ts).
 * sendAt (اختیاری): اگر بیش از ۶۰ ثانیه در آینده باشد زمان‌بندی می‌شود؛ در غیر این صورت فوری ارسال می‌شود.
 * ok=false و unknown=true یعنی نتیجه نامشخص (Timeout/…)؛ فراخواننده نباید بدون بررسی وضعیت دوباره ارسال کند.
 */
export async function postBulk(o: { mobiles: string[]; text: string; sendAt?: Date | null }): Promise<BulkResult> {
  const fail = (error: string, code: number, fatal: boolean): BulkResult => ({ ok: false, error, code, fatal, unknown: false });
  const mobiles = [...new Set(o.mobiles)];
  if (mobiles.length === 0) return fail("شماره‌ای برای ارسال وجود ندارد.", -3, false);
  if (mobiles.length > BULK_MAX) return fail(`حداکثر ${BULK_MAX} شماره در هر درخواست مجاز است.`, -3, false);
  if (!smsApiConfigured()) return fail("SMSIR_API_KEY تنظیم نشده است.", -1, true);
  const line = smsLineNumber();
  if (!line) return fail("SMSIR_LINE_NUMBER (شماره‌ی خط ارسال) تنظیم نشده است.", -4, true);
  const text = o.text.trim();
  if (!text) return fail(STATUS_FA[103], 103, false);

  let sendDateTime: number | undefined;
  if (o.sendAt) {
    const t = o.sendAt.getTime();
    if (t > Date.now() + BULK_MAX_SCHEDULE_DAYS * 86_400_000) return fail(`ارسال زمان‌بندی‌شده حداکثر ${BULK_MAX_SCHEDULE_DAYS} روز آینده ممکن است.`, -5, false);
    // اگر زمان انتخابی گذشته یا همین لحظه است، ارسال فوری انجام شود
    if (t > Date.now() + 60_000) sendDateTime = Math.floor(t / 1000);
  }

  const r = await call<{ packId?: string; messageIds?: number[]; cost?: number }>("/v1/send/bulk", {
    method: "POST",
    body: { lineNumber: line, messageText: text, mobiles, ...(sendDateTime ? { sendDateTime } : {}) },
    timeoutMs: process.env.SMSIR_TIMEOUT_MS ? defaultTimeoutMs() : 30_000,
  });
  if (!r.ok) return { ok: false, error: r.error, code: r.code, fatal: r.fatal, unknown: !!r.unknown };
  const ids = Array.isArray(r.data?.messageIds) ? r.data.messageIds : [];
  return { ok: true, packId: String(r.data?.packId ?? ""), messageIds: ids, cost: Number(r.data?.cost) || 0 };
}

/**
 * ارسال مستقیم (بدون کمپین) یک متن به تعداد کمی شماره، مثلاً «ارسال آزمایشی»؛ هر شماره یک ردیف در sms_logs دارد
 * و نتیجه‌ی Timeout به‌صورت «نامشخص» ثبت می‌شود.
 */
export async function sendBulkSms(o: { kind: SmsKind; mobiles: string[]; text: string; sendAt?: Date | null }): Promise<BulkResult> {
  const mobiles = [...new Set(o.mobiles)].slice(0, BULK_MAX);
  const ids: number[] = [];
  for (const phone of mobiles) {
    const id = await claimRow({ kind: o.kind, phone, templateId: null }).catch(() => null);
    if (id !== null) ids.push(id);
  }
  const res = await postBulk({ mobiles, text: o.text, sendAt: o.sendAt });
  await Promise.all(
    ids.map((id, i) =>
      res.ok
        ? finalizeRow(id, { status: "accepted", messageId: res.messageIds[i] != null ? String(res.messageIds[i]) : "", packId: res.packId, statusCode: 1 })
        : finalizeRow(id, { status: res.unknown ? "unknown" : "failed", statusCode: res.code, error: res.error }),
    ),
  );
  return res;
}

/**
 * ارسال کد تأیید ورود با قالب SMSIR_OTP_TEMPLATE_ID (پارامتر قالب معمولاً #CODE# یا #Code# است).
 * accepted = پذیرفته شد | failed = قطعاً ارسال نشد | unknown = نتیجه نامشخص (Timeout)
 */
export async function sendOtpSms(phone: string, code: string): Promise<SmsOutcome> {
  const templateId = envTemplateId("SMSIR_OTP_TEMPLATE_ID");
  if (!smsApiConfigured() || !templateId) return "failed";
  const r = await sendTemplateSms({ kind: "otp", phone, templateId, vars: { code }, fallbackParams: ["Code"] });
  if (!r.ok) console.error("[sms] otp not accepted:", r.outcome, r.error);
  return r.outcome === "duplicate" ? "failed" : r.outcome;
}

/** پیامک «سفارش شما ثبت/پرداخت شد»؛ فقط وقتی SMSIR_ORDER_TEMPLATE_ID تنظیم شده باشد ارسال می‌شود (هیچ‌وقت خطا نمی‌اندازد) */
export async function sendOrderSms(o: { phone: string; customerName: string; code: string; total: number; itemsCount: number; trackingCode?: string }) {
  try {
    const templateId = envTemplateId("SMSIR_ORDER_TEMPLATE_ID");
    if (!smsApiConfigured() || !templateId) return;
    const r = await sendTemplateSms({
      kind: "order",
      phone: o.phone,
      templateId,
      // هر سفارش فقط یک پیامک «ثبت/پرداخت» می‌گیرد (حتی اگر تأیید پرداخت چند بار اجرا شود)
      dedupeKey: `order:${o.code}:paid`,
      vars: { name: o.customerName, order: o.code, total: formatPrice(o.total), count: o.itemsCount, tracking: o.trackingCode },
    });
    if (!r.ok && r.outcome !== "duplicate") console.error("[sms] order sms not accepted:", r.outcome, r.error);
  } catch (e) {
    console.error("[sms] order sms error:", e instanceof Error ? e.message : e);
  }
}

/**
 * آیا مجاز به ارسال پیامک تبلیغاتی/اطلاع‌رسانی جشنواره‌ها به این کاربر هستیم؟
 * ارسال گروهی (همه‌ی کاربران / خریداران) کاربرانی که انصراف داده‌اند را حذف می‌کند.
 * پیامک‌های ضروری (کد ورود، سفارش) و «موجود شد» (که خود مشتری درخواست کرده) به این تنظیم وابسته نیستند.
 */
export function canSendPromoSms(user: { smsOptOut: boolean }): boolean {
  return !user.smsOptOut;
}
