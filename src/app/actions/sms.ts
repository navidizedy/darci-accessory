"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { products } from "@/db/schema";
import { requireAdminAction } from "@/lib/auth";
import { BULK_MAX_SCHEDULE_DAYS, getCredit, listTemplates, sendBulkSms, smsApiConfigured, smsLineNumber } from "@/lib/sms";
import { CampaignBusyError, loadAudience, pendingStockRecipients, runningCampaign, startCampaign, type Audience } from "@/lib/sms-campaign";
import { smsParts } from "@/lib/sms-vars";
import { fromTehran } from "@/lib/tz";
import { cleanPhone, field, parseInteger, type ActionState } from "@/lib/validation";
import { toEn, toFa } from "@/lib/format";

const MESSAGE_MAX = 500;
const BUSY_MESSAGE = "یک ارسال گروهی هنوز در حال انجام است. پس از پایان آن دوباره تلاش کنید.";

/** متن پیام ارسال گروهی (فاصله‌های اضافی و نویسه‌های کنترلی حذف می‌شود؛ خط جدید حفظ می‌شود) */
function readMessage(fd: FormData): { text: string; error?: string } {
  const text = field(fd, "message")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200E\u200F\u202A-\u202E]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) return { text, error: "متن پیام را بنویسید." };
  if (text.length > MESSAGE_MAX) return { text, error: `متن پیام حداکثر ${toFa(MESSAGE_MAX)} نویسه باشد.` };
  return { text };
}

/** زمان‌بندی (اختیاری): ورودی datetime-local به وقت تهران؛ باید از اکنون تا ۳۶۵ روز آینده باشد */
function readSchedule(fd: FormData): { at: Date | null; error?: string } {
  if (field(fd, "schedule") !== "1") return { at: null };
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(toEn(field(fd, "sendAt")));
  if (!m) return { at: null, error: "تاریخ و ساعت ارسال زمان‌بندی‌شده را وارد کنید." };
  const at = fromTehran(+m[1], +m[2], +m[3], +m[4], +m[5]);
  if (Number.isNaN(at.getTime())) return { at: null, error: "تاریخ ارسال نامعتبر است." };
  if (at.getTime() < Date.now() - 60_000) return { at: null, error: "زمان ارسال نمی‌تواند گذشته باشد." };
  if (at.getTime() > Date.now() + BULK_MAX_SCHEDULE_DAYS * 86_400_000) return { at: null, error: `ارسال زمان‌بندی‌شده حداکثر ${toFa(BULK_MAX_SCHEDULE_DAYS)} روز آینده ممکن است.` };
  return { at };
}

/** پیش از شروع ارسال: خط ارسال تنظیم باشد و اعتبار پیامک برای حداقل یک بخش به‌ازای هر گیرنده کافی باشد */
async function preflight(text: string, recipients: number): Promise<string | null> {
  if (!smsApiConfigured()) return "SMSIR_API_KEY تنظیم نشده است.";
  if (!smsLineNumber()) return "شماره‌ی خط ارسال (SMSIR_LINE_NUMBER) تنظیم نشده است؛ ارسال گروهی بدون آن ممکن نیست.";
  const credit = await getCredit();
  if (credit.ok) {
    const need = smsParts(text).parts * recipients;
    if (credit.data < need) return `اعتبار پیامک کافی نیست: حدود ${toFa(need)} اعتبار لازم است و ${toFa(Math.floor(credit.data))} موجود است.`;
  }
  return null;
}

/** ارسال آزمایشی: همان متن به یک شماره (بدون کمپین) */
async function sendTest(fd: FormData, text: string): Promise<ActionState> {
  const phone = cleanPhone(field(fd, "testPhone"));
  if (!/^09\d{9}$/.test(phone)) return { ok: false, message: "برای ارسال آزمایشی، شماره‌ی موبایل معتبر وارد کنید." };
  const bad = await preflight(text, 1);
  if (bad) return { ok: false, message: bad };
  const s = await sendBulkSms({ kind: "test", mobiles: [phone], text });
  if (s.ok) return { ok: true, message: `پیامک آزمایشی به ${toFa(phone)} توسط sms.ir پذیرفته شد (تحویل به گوشی در «سوابق ارسال» به‌روز می‌شود).` };
  if (s.unknown) return { ok: false, message: `نتیجه‌ی ارسال نامشخص است (${s.error}). قبل از تلاش دوباره، وضعیت را در «سوابق ارسال» بررسی کنید تا پیامک دوباره ارسال نشود.` };
  return { ok: false, message: `ارسال ناموفق: ${s.error}` };
}

/** ارسال گروهی (بدون قالب) به همه‌ی کاربران یا مشتریانِ دارای خرید، فوری یا زمان‌بندی‌شده (+ ارسال آزمایشی به یک شماره) */
export async function sendBroadcast(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdminAction("sendBroadcast");
  const audience: Audience = field(fd, "audience") === "buyers" ? "buyers" : "all";
  const msg = readMessage(fd);
  if (msg.error) return { ok: false, message: msg.error };

  if (field(fd, "intent") === "test") return sendTest(fd, msg.text);

  const sch = readSchedule(fd);
  if (sch.error) return { ok: false, message: sch.error };

  if (await runningCampaign()) return { ok: false, message: BUSY_MESSAGE };
  const { recipients, skipped } = await loadAudience(audience);
  if (recipients.length === 0) return { ok: false, message: "هیچ گیرنده‌ی مجازی پیدا نشد." };
  const bad = await preflight(msg.text, recipients.length);
  if (bad) return { ok: false, message: bad };

  try {
    await startCampaign({
      kind: audience === "buyers" ? "buyers" : "broadcast",
      title: audience === "buyers" ? "ارسال به مشتریانِ دارای خرید" : "ارسال به همه‌ی کاربران",
      text: msg.text,
      sendAt: sch.at,
      recipients,
      skipped,
      admin,
    });
  } catch (e) {
    if (e instanceof CampaignBusyError) return { ok: false, message: BUSY_MESSAGE };
    throw e;
  }
  revalidatePath("/admin/sms");
  return {
    ok: true,
    message: `${sch.at ? "ارسال زمان‌بندی‌شده" : "ارسال"} برای ${toFa(recipients.length)} نفر شروع شد${skipped ? ` (${toFa(skipped)} نفر که پیامک تبلیغاتی را لغو کرده‌اند یا مسدودند حذف شدند)` : ""}. پیشرفت را در تب «سوابق ارسال» ببینید.`,
  };
}

/** ارسال پیامک «موجود شد» (گروهی، بدون قالب) به همه‌ی درخواست‌های در انتظارِ یک محصول؛ شماره‌هایی که پیامک برایشان رفت «اطلاع داده شد» می‌شوند */
export async function sendStockSms(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdminAction("sendStockSms");
  const productId = parseInteger(field(fd, "productId"));
  if (!Number.isInteger(productId) || productId <= 0) return { ok: false, message: "یک محصول انتخاب کنید." };
  const [p] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!p) return { ok: false, message: "محصول پیدا نشد." };
  if (!p.isActive || p.stock <= 0) return { ok: false, message: "این محصول هنوز موجود نشده است؛ پس از افزایش موجودی پیامک را بفرستید." };
  const msg = readMessage(fd);
  if (msg.error) return { ok: false, message: msg.error };

  if (field(fd, "intent") === "test") return sendTest(fd, msg.text);

  if (await runningCampaign()) return { ok: false, message: BUSY_MESSAGE };
  const recipients = await pendingStockRecipients(productId);
  if (recipients.length === 0) return { ok: false, message: "برای این محصول درخواست در انتظاری وجود ندارد." };
  const bad = await preflight(msg.text, recipients.length);
  if (bad) return { ok: false, message: bad };

  try {
    await startCampaign({
      kind: "stock",
      title: `موجود شد: ${p.name}`,
      text: msg.text,
      productId,
      recipients,
      admin,
    });
  } catch (e) {
    if (e instanceof CampaignBusyError) return { ok: false, message: BUSY_MESSAGE };
    throw e;
  }
  revalidatePath("/admin/sms");
  revalidatePath("/admin", "layout");
  return { ok: true, message: `ارسال پیامک برای ${toFa(recipients.length)} نفر شروع شد. هر شماره پس از ارسال موفق «اطلاع داده شد» می‌شود.` };
}

export async function refreshSmsTemplates(): Promise<void> {
  await requireAdminAction("refreshSmsTemplates");
  await listTemplates(true);
  revalidatePath("/admin/sms");
}

