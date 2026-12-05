import {
  and,
  count,
  desc,
  eq,
  exists,
  inArray,
  isNull,
  sql,
} from "drizzle-orm";
import { db, pool } from "@/db";
import {
  orders,
  smsCampaigns,
  smsLogs,
  stockNotifications,
  users,
} from "@/db/schema";
import { BULK_MAX, postBulk, smsGet } from "@/lib/sms";

export type Recipient = { phone: string; notifyId?: number };
export type Audience = "all" | "buyers";

const VALID_PHONE = sql`${users.phone} ~ '^09[0-9]{9}$'`;
const hasPaidOrder = exists(
  db
    .select({ x: sql`1` })
    .from(orders)
    .where(and(eq(orders.userId, users.id), eq(orders.paymentStatus, "paid"))),
);

/** تعداد گیرندگان مجاز و حذف‌شده (انصراف‌داده / مسدود) برای هر مخاطب */
export async function audienceStats() {
  const base = and(VALID_PHONE);
  const one = async (extra?: ReturnType<typeof and>) => {
    const [r] = await db
      .select({
        eligible:
          sql<number>`count(*) filter (where ${users.smsOptOut} = false and ${users.isBlocked} = false)`.mapWith(
            Number,
          ),
        optedOut:
          sql<number>`count(*) filter (where ${users.smsOptOut} = true and ${users.isBlocked} = false)`.mapWith(
            Number,
          ),
        blocked:
          sql<number>`count(*) filter (where ${users.isBlocked} = true)`.mapWith(
            Number,
          ),
      })
      .from(users)
      .where(extra ? and(base, extra) : base);
    return r;
  };
  const [all, buyers] = await Promise.all([one(), one(hasPaidOrder)]);
  return { all, buyers };
}

/** گیرندگان یک ارسال گروهی؛ کاربرانی که پیامک تبلیغاتی را لغو کرده‌اند یا مسدودند حذف می‌شوند */
export async function loadAudience(
  kind: Audience,
): Promise<{ recipients: Recipient[]; skipped: number }> {
  const scope =
    kind === "buyers" ? and(VALID_PHONE, hasPaidOrder) : VALID_PHONE;
  const rows = await db
    .select({
      phone: users.phone,
      optOut: users.smsOptOut,
      blocked: users.isBlocked,
    })
    .from(users)
    .where(scope);
  const recipients: Recipient[] = [];
  let skipped = 0;
  for (const r of rows) {
    if (r.optOut || r.blocked) {
      skipped++;
      continue;
    }
    recipients.push({ phone: r.phone });
  }
  return { recipients, skipped };
}

/**
 * ─────────────── ارسال گروهی بدون Worker مستقل ───────────────
 * معماری:
 *  1) startCampaign: کمپین و «همه‌ی گیرندگان» (هر کدام یک ردیف pending در sms_logs) در یک تراکنش ثبت می‌شوند.
 *  2) runSmsQueue: داخل همین سرور وب (تایمر bootstrap + فراخوانی بلافاصله پس از ثبت کمپین) صف را پردازش می‌کند.
 *  3) جلوگیری از اجرای هم‌زمان/ارسال تکراری با ابزارهای PostgreSQL:
 *     • pg_try_advisory_lock: در کل سیستم (چند Instance) فقط یک پردازش‌گر فعال است.
 *     • FOR UPDATE SKIP LOCKED + تغییر وضعیت pending→processing در یک دستور: هر ردیف فقط یک بار «برداشته» می‌شود.
 *     • ایندکس یکتای (campaign_id, phone): یک شماره در یک کمپین بیش از یک پیامک ندارد.
 *     • ایندکس یکتای جزئی sms_campaigns_single_active_idx: هم‌زمان فقط یک کمپین فعال.
 *  4) ردیف processing با قفل مهلت‌دار (locked_until): اگر سرور وسط ارسال قطع شود، پس از انقضای قفل «unknown» می‌شود
 *     (نه pending)، چون ممکن است sms.ir پیامک را پذیرفته باشد. هیچ پیامک unknown بدون بررسی گزارش sms.ir دوباره ارسال نمی‌شود.
 */

export class CampaignBusyError extends Error {
  constructor() {
    super("یک ارسال گروهی هنوز در حال انجام است.");
  }
}

/** کمپین فعال (در صف/در حال ارسال)؛ فقط برای پیام سریع به مدیر — تضمین اصلی ایندکس یکتای دیتابیس است */
export async function runningCampaign() {
  const [r] = await db
    .select({ id: smsCampaigns.id })
    .from(smsCampaigns)
    .where(inArray(smsCampaigns.status, ["queued", "running"]))
    .orderBy(desc(smsCampaigns.id))
    .limit(1);
  return r ?? null;
}

/** مجموع شماره‌ی هر درخواست ارسال گروهی در sms.ir حداکثر ۱۰۰ است */
const BATCH = BULK_MAX;
const INSERT_CHUNK = 1000;

/**
 * ارسال گروهی را در صف ثبت می‌کند و بلافاصله پردازش صف را (در پس‌زمینه) شروع می‌کند؛ پیشرفت در sms_campaigns/sms_logs ثبت می‌شود.
 * متن پیام برای همه یکسان است و بدون قالب با /v1/send/bulk در دسته‌های ۱۰۰تایی ارسال می‌شود.
 * اگر sendAt در آینده باشد، پیامک‌ها همین حالا به sms.ir سپرده می‌شوند و خودِ sms.ir در زمان مقرر ارسال می‌کند.
 * اگر کمپین دیگری فعال باشد CampaignBusyError پرتاب می‌شود.
 */
export async function startCampaign(o: {
  kind: "broadcast" | "buyers" | "stock";
  title: string;
  text: string;
  sendAt?: Date | null;
  productId?: number | null;
  recipients: Recipient[];
  skipped?: number;
  admin: { id: number; name: string };
}): Promise<number> {
  const seen = new Set<string>();
  const recipients = o.recipients.filter((r) =>
    seen.has(r.phone) ? false : (seen.add(r.phone), true),
  );
  let id: number;
  try {
    id = await db.transaction(async (tx) => {
      const [c] = await tx
        .insert(smsCampaigns)
        .values({
          kind: o.kind,
          title: o.title.slice(0, 120),
          messageText: o.text,
          scheduledAt: o.sendAt ?? null,
          productId: o.productId ?? null,
          total: recipients.length,
          skipped: o.skipped ?? 0,
          status: "queued",
          createdBy: o.admin.id,
          createdByName: o.admin.name,
        })
        .returning({ id: smsCampaigns.id });
      for (let i = 0; i < recipients.length; i += INSERT_CHUNK) {
        await tx
          .insert(smsLogs)
          .values(
            recipients
              .slice(i, i + INSERT_CHUNK)
              .map((r) => ({
                kind: o.kind,
                phone: r.phone,
                campaignId: c.id,
                status: "pending" as const,
              })),
          )
          .onConflictDoNothing();
      }
      return c.id;
    });
  } catch (e) {
    const err = e as {
      code?: string;
      cause?: { code?: string; constraint?: string };
      constraint?: string;
    };
    const code = err.code ?? err.cause?.code;
    const constraint = err.constraint ?? err.cause?.constraint;
    if (code === "23505" && constraint === "sms_campaigns_single_active_idx")
      throw new CampaignBusyError();
    throw e;
  }
  kickSmsQueue();
  return id;
}

/* ------------------------------------------------------------- queue runner ------------------------------------------------------------- */

const LOCK_KEY = 727003; // کلید قفل اختصاصی پردازشگر پیامک (727001/727002 برای راه‌اندازی اولیه است)
const MAX_QUEUE_RUN_MS = 10 * 60 * 1000;
const BATCH_GAP_MS = 700;
const RECONCILE_AFTER_MIN = 15;
const MAX_SEND_ATTEMPTS = 3;
const g = globalThis as typeof globalThis & {
  __smsQueueRunning?: boolean;
  __smsHousekeepAt?: number;
};

/** بدون انتظار صف را پردازش می‌کند (خطاها فقط لاگ می‌شوند) */
export function kickSmsQueue() {
  void runSmsQueue().catch((e) =>
    console.error(
      "[sms] queue run failed:",
      e instanceof Error ? e.message : e,
    ),
  );
}

export type QueueRunStats = {
  claimed: number;
  batches: number;
  skippedLock: boolean;
};

type Claimed = { id: number; campaign_id: number; phone: string };

async function claimBatch(): Promise<Claimed[]> {
  const r = await pool.query<Claimed>(
    `WITH target AS (
       SELECT l.campaign_id FROM sms_logs l
       JOIN sms_campaigns c ON c.id = l.campaign_id
       WHERE l.status = 'pending' AND c.status IN ('queued', 'running')
       ORDER BY l.id LIMIT 1
     ),
     picked AS (
       SELECT l.id FROM sms_logs l
       WHERE l.status = 'pending' AND l.campaign_id = (SELECT campaign_id FROM target)
       ORDER BY l.id LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     UPDATE sms_logs SET status = 'processing', attempts = attempts + 1, updated_at = now(),
       locked_until = now() + make_interval(secs => 150)
     WHERE id IN (SELECT id FROM picked)
     RETURNING id, campaign_id, phone`,
    [BATCH],
  );
  return r.rows.sort((a, b) => a.id - b.id);
}

/** پردازش صف ارسال گروهی + بررسی نتیجه‌ی نامشخص‌ها + همگام‌سازی وضعیت تحویل؛ امن برای فراخوانی هم‌زمان/مکرر */

export async function runSmsQueue(
  opts: { maxMs?: number } = {},
): Promise<QueueRunStats> {
  const stats: QueueRunStats = {
    claimed: 0,
    batches: 0,
    skippedLock: false,
  };

  if (g.__smsQueueRunning) {
    return { ...stats, skippedLock: true };
  }

  g.__smsQueueRunning = true;

  let client: Awaited<ReturnType<typeof pool.connect>> | undefined;
  let lockAcquired = false;
  let broken: Error | undefined;

  try {
    // اتصال دیتابیس هم داخل try قرار گرفت
    client = await pool.connect();

    const lock = await client.query<{ ok: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS ok",
      [LOCK_KEY],
    );

    if (!lock.rows[0]?.ok) {
      return { ...stats, skippedLock: true };
    }

    lockAcquired = true;

    await recoverStale();

    const deadline = Date.now() + (opts.maxMs ?? MAX_QUEUE_RUN_MS);
    let consecutiveUnknown = 0;

    while (Date.now() < deadline) {
      const batch = await claimBatch();

      if (batch.length === 0) break;

      stats.claimed += batch.length;
      stats.batches++;

      const outcome = await sendBatch(batch);

      consecutiveUnknown = outcome === "unknown" ? consecutiveUnknown + 1 : 0;

      if (outcome === "stopped") continue;

      if (consecutiveUnknown >= 3) {
        await stopCampaign(
          batch[0].campaign_id,
          "سرویس پیامک چند بار پشت‌سرهم پاسخ قطعی نداد؛ ارسال متوقف شد.",
        );

        consecutiveUnknown = 0;
        continue;
      }

      await new Promise((resolve) =>
        setTimeout(resolve, outcome === "unknown" ? 3000 : BATCH_GAP_MS),
      );
    }

    await housekeeping();

    return stats;
  } catch (error) {
    broken = error instanceof Error ? error : new Error(String(error));

    throw error;
  } finally {
    try {
      // آزادسازی قفل PostgreSQL در صورت دریافت آن
      if (client && lockAcquired) {
        await client
          .query("SELECT pg_advisory_unlock($1)", [LOCK_KEY])
          .catch((error) => {
            broken = error instanceof Error ? error : new Error(String(error));
          });
      }
    } finally {
      try {
        if (client) {
          client.release(broken);
        }
      } finally {
        // حتی در صورت شکست اتصال یا آزادسازی قفل
        // فلگ پردازشگر حتماً آزاد می‌شود
        g.__smsQueueRunning = false;
      }
    }
  }
}

/** ردیف‌های processing که قفلشان منقضی شده (قطع شدن سرور وسط ارسال) → unknown، هرگز pending */
export async function recoverStale(): Promise<number> {
  const r = await pool.query<{ campaign_id: number | null }>(
    `UPDATE sms_logs SET status = 'unknown', locked_until = NULL, updated_at = now(),
       error = 'پردازش نیمه‌کاره ماند (قطع سرور/تایم‌اوت)؛ نتیجه‌ی ارسال نامشخص است.'
     WHERE status = 'processing' AND locked_until < now()
     RETURNING campaign_id`,
  );
  const ids = [
    ...new Set(
      r.rows.map((x) => x.campaign_id).filter((x): x is number => x != null),
    ),
  ];
  for (const id of ids) await refreshCampaign(id);
  return r.rowCount ?? 0;
}

async function sendBatch(
  batch: Claimed[],
): Promise<"ok" | "failed" | "unknown" | "stopped"> {
  const campaignId = batch[0].campaign_id;
  const ids = batch.map((b) => b.id);
  const phones = batch.map((b) => b.phone);
  const [camp] = await db
    .select()
    .from(smsCampaigns)
    .where(eq(smsCampaigns.id, campaignId))
    .limit(1);
  if (!camp) {
    await setBatch(ids, "failed", { error: "کمپین پیدا نشد." });
    return "failed";
  }
  if (camp.status === "queued")
    await db
      .update(smsCampaigns)
      .set({ status: "running" })
      .where(
        and(eq(smsCampaigns.id, campaignId), eq(smsCampaigns.status, "queued")),
      );

  const sendAt =
    camp.scheduledAt && camp.scheduledAt.getTime() > Date.now() + 60_000
      ? camp.scheduledAt
      : null;
  const res = await postBulk({
    mobiles: phones,
    text: camp.messageText,
    sendAt,
  });

  if (res.ok) {
    await pool.query(
      `UPDATE sms_logs l SET status = 'accepted', message_id = t.mid, pack_id = $3, status_code = 1, error = '',
         locked_until = NULL, updated_at = now()
       FROM unnest($1::int[], $2::text[]) AS t(id, mid)
       WHERE l.id = t.id AND l.status = 'processing'`,
      [
        ids,
        batch.map((_, i) =>
          res.messageIds[i] != null ? String(res.messageIds[i]) : "",
        ),
        res.packId,
      ],
    );
    await pool.query(
      "UPDATE sms_campaigns SET cost = cost + $2 WHERE id = $1",
      [campaignId, res.cost],
    );
    if (camp.kind === "stock" && camp.productId) {
      await pool.query(
        "UPDATE stock_notifications SET notified_at = now() WHERE product_id = $1 AND notified_at IS NULL AND phone = ANY($2::text[])",
        [camp.productId, phones],
      );
    }
    await refreshCampaign(campaignId);
    return "ok";
  }

  if (res.unknown) {
    // نتیجه نامشخص: ممکن است sms.ir پذیرفته باشد → unknown (هرگز خودکار دوباره ارسال نمی‌شود)
    await setBatch(ids, "unknown", { error: res.error, code: res.code });
    await refreshCampaign(campaignId);
    return "unknown";
  }
  await setBatch(ids, "failed", { error: res.error, code: res.code });
  if (res.fatal) {
    await stopCampaign(campaignId, `ارسال متوقف شد: ${res.error}`);
    return "stopped";
  }
  await refreshCampaign(campaignId);
  return "failed";
}

async function setBatch(
  ids: number[],
  status: "failed" | "unknown",
  o: { error: string; code?: number },
) {
  await pool.query(
    `UPDATE sms_logs SET status = $2, error = $3, status_code = $4, locked_until = NULL, updated_at = now()
     WHERE id = ANY($1::int[]) AND status = 'processing'`,
    [ids, status, o.error.slice(0, 300), o.code ?? null],
  );
}

/** کمپین را متوقف می‌کند؛ ردیف‌های pending باقی‌مانده «ناموفق» می‌شوند (هرگز ارسال نشده‌اند) */
async function stopCampaign(id: number, reason: string) {
  await pool.query(
    "UPDATE sms_logs SET status = 'failed', error = $2, updated_at = now() WHERE campaign_id = $1 AND status = 'pending'",
    [id, reason.slice(0, 300)],
  );
  await refreshCampaign(id, "stopped");
}

/** شمارنده‌های کمپین را از روی sms_logs بازمحاسبه می‌کند و در صورت تمام شدن کار، وضعیت پایانی می‌دهد (idempotent) */
export async function refreshCampaign(id: number, forceStatus?: "stopped") {
  await pool.query(
    `UPDATE sms_campaigns c SET
       sent = s.sent, delivered = s.delivered, failed = s.failed, unknown = s.unknown
     FROM (
       SELECT count(*) FILTER (WHERE status IN ('accepted', 'delivered'))::int AS sent,
              count(*) FILTER (WHERE status = 'delivered')::int AS delivered,
              count(*) FILTER (WHERE status = 'failed')::int AS failed,
              count(*) FILTER (WHERE status = 'unknown')::int AS unknown
       FROM sms_logs WHERE campaign_id = $1
     ) s WHERE c.id = $1`,
    [id],
  );
  if (forceStatus) {
    await pool.query(
      "UPDATE sms_campaigns SET status = $2, finished_at = now() WHERE id = $1 AND status IN ('queued', 'running')",
      [id, forceStatus],
    );
    return;
  }
  await pool.query(
    `UPDATE sms_campaigns SET finished_at = now(),
       status = CASE WHEN scheduled_at IS NOT NULL AND scheduled_at > now() + interval '60 seconds' AND sent > 0 THEN 'scheduled' ELSE 'done' END
     WHERE id = $1 AND status IN ('queued', 'running')
       AND NOT EXISTS (SELECT 1 FROM sms_logs WHERE campaign_id = $1 AND status IN ('pending', 'processing'))`,
    [id],
  );
}

/* ---------------------------------------------- نتیجه‌ی نامشخص و وضعیت تحویل (گزارش sms.ir) ---------------------------------------------- */

type Report = {
  messageId?: number;
  mobile?: number | string;
  messageText?: string;
  sendDateTime?: number;
  deliveryState?: number | null;
};

const normMobile = (m: number | string | undefined) => {
  const s = String(m ?? "").replace(/\D/g, "");
  return /^9\d{9}$/.test(s) ? `0${s}` : s;
};
const normText = (t: string | undefined) =>
  (t ?? "").replace(/\s+/g, " ").trim();

/** وضعیت تحویل sms.ir → وضعیت پیامک: ۱ = رسیده به گوشی | ۲،۴،۶،۷ = قطعاً نرسیده | بقیه (در راه/نامشخص) = بدون تغییر */
export function statusFromDelivery(
  state: number | null | undefined,
): "delivered" | "failed" | null {
  if (state === 1) return "delivered";
  if (state === 2 || state === 4 || state === 6 || state === 7) return "failed";
  return null;
}

async function housekeeping() {
  const now = Date.now();
  if (g.__smsHousekeepAt && now - g.__smsHousekeepAt < 60_000) return;
  g.__smsHousekeepAt = now;
  try {
    await reconcileUnknown();
  } catch (e) {
    console.error(
      "[sms] reconcile failed:",
      e instanceof Error ? e.message : e,
    );
  }
  try {
    await syncDelivery();
  } catch (e) {
    console.error(
      "[sms] delivery sync failed:",
      e instanceof Error ? e.message : e,
    );
  }
}

/** همه‌ی پیام‌های «امروز» از گزارش زنده‌ی sms.ir؛ null = گزارش کامل دریافت نشد (نتیجه قطعی نیست) */
async function fetchLiveReport(): Promise<Report[] | null> {
  const all: Report[] = [];
  const size = 100;
  for (let page = 1; page <= 50; page++) {
    const r = await smsGet<Report[]>("/v1/send/live", {
      pageNumber: page,
      pageSize: size,
    });
    if (!r.ok) return null;
    const arr = Array.isArray(r.data) ? r.data : [];
    all.push(...arr);
    if (arr.length < size) return all;
  }
  return null; // بیش از سقف صفحه‌ها؛ گزارش ناقص است
}

type UnknownRow = {
  id: number;
  phone: string;
  kind: string;
  campaign_id: number | null;
  attempts: number;
  updated_at: Date;
  message_text: string | null;
  scheduled_future: boolean | null;
};

/**
 * بررسی پیامک‌های «نامشخص» با گزارش sms.ir:
 *  • اگر در گزارش پیدا شد (همان شماره و متن، بعد از زمان تلاش) → accepted (+ شناسه‌ی پیام)
 *  • اگر گزارش کامل دریافت شد و پیدا نشد، و پیامک متعلق به کمپین غیر‌زمان‌بندی‌شده است و ≥ ۱۵ دقیقه گذشته → امن است که دوباره pending شود
 *    (حداکثر ۳ تلاش؛ سپس failed). پیامک‌های کد ورود/سفارش/آزمایشی هرگز دوباره ارسال نمی‌شوند.
 */
export async function reconcileUnknown(): Promise<{
  matched: number;
  requeued: number;
  failed: number;
}> {
  const out = { matched: 0, requeued: 0, failed: 0 };
  const rows = (
    await pool.query<UnknownRow>(
      `SELECT l.id, l.phone, l.kind, l.campaign_id, l.attempts, l.updated_at, c.message_text,
              (c.scheduled_at IS NOT NULL AND c.scheduled_at > now() - interval '5 minutes') AS scheduled_future
       FROM sms_logs l LEFT JOIN sms_campaigns c ON c.id = l.campaign_id
       WHERE l.status = 'unknown' AND l.created_at > now() - interval '20 hours'
       ORDER BY l.id LIMIT 500`,
    )
  ).rows;
  if (rows.length === 0) return out;
  const report = await fetchLiveReport();
  if (!report) return out;

  const byPhone = new Map<string, Report[]>();
  for (const m of report) {
    const k = normMobile(m.mobile);
    byPhone.set(k, [...(byPhone.get(k) ?? []), m]);
  }
  const touched = new Set<number>();
  for (const row of rows) {
    const since = Math.floor(row.updated_at.getTime() / 1000) - 600; // خودِ تلاش، کمی قبل از ثبت وضعیت unknown شروع شده
    const hit = (byPhone.get(row.phone) ?? []).find(
      (m) =>
        (m.sendDateTime ?? 0) >= since &&
        (row.campaign_id == null ||
          normText(m.messageText) === normText(row.message_text ?? "")),
    );
    if (hit) {
      const st = statusFromDelivery(hit.deliveryState) ?? "accepted";
      await pool.query(
        `UPDATE sms_logs SET status = $2, message_id = $3, delivery_state = $4, status_code = 1, error = '', updated_at = now()
         WHERE id = $1 AND status = 'unknown'`,
        [
          row.id,
          st,
          hit.messageId != null ? String(hit.messageId) : "",
          hit.deliveryState ?? null,
        ],
      );
      out.matched++;
      if (row.campaign_id) touched.add(row.campaign_id);
      continue;
    }
    // فقط کمپین‌های فوری و پس از مهلت کافی؛ OTP/سفارش/آزمایشی هرگز دوباره ارسال نمی‌شوند
    const ageMin = (Date.now() - row.updated_at.getTime()) / 60_000;
    if (
      !row.campaign_id ||
      row.scheduled_future ||
      ageMin < RECONCILE_AFTER_MIN
    )
      continue;
    if (row.attempts >= MAX_SEND_ATTEMPTS) {
      await pool.query(
        "UPDATE sms_logs SET status = 'failed', error = 'در گزارش sms.ir یافت نشد و سقف تلاش مجدد پر شد.', updated_at = now() WHERE id = $1 AND status = 'unknown'",
        [row.id],
      );
      out.failed++;
      touched.add(row.campaign_id);
      continue;
    }
    // کمپین باید دوباره فعال شود؛ اگر کمپین دیگری فعال است (ایندکس یکتا) این ردیف در چرخه‌ی بعد بررسی می‌شود
    if (!(await reactivateCampaign(row.campaign_id))) continue;
    const r = await pool.query(
      "UPDATE sms_logs SET status = 'pending', error = '', updated_at = now() WHERE id = $1 AND status = 'unknown'",
      [row.id],
    );
    out.requeued += r.rowCount ?? 0;
    touched.add(row.campaign_id);
  }
  for (const id of touched) await refreshCampaign(id);
  return out;
}

async function reactivateCampaign(id: number): Promise<boolean> {
  try {
    await pool.query(
      "UPDATE sms_campaigns SET status = 'running', finished_at = NULL WHERE id = $1 AND status IN ('done', 'stopped')",
      [id],
    );
    const { rows } = await pool.query<{ status: string }>(
      "SELECT status FROM sms_campaigns WHERE id = $1",
      [id],
    );
    return rows[0]?.status === "running" || rows[0]?.status === "queued";
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return false;
    throw e;
  }
}

/** وضعیت تحویل پیامک‌های accepted را از گزارش sms.ir می‌گیرد: accepted → delivered یا failed */
export async function syncDelivery(): Promise<number> {
  const rows = (
    await pool.query<{
      id: number;
      message_id: string;
      pack_id: string;
      campaign_id: number | null;
    }>(
      `SELECT id, message_id, pack_id, campaign_id FROM sms_logs
       WHERE status = 'accepted' AND message_id <> '' AND updated_at < now() - interval '2 minutes' AND created_at > now() - interval '3 days'
       ORDER BY updated_at LIMIT 100`,
    )
  ).rows;
  if (rows.length === 0) return 0;
  const states = new Map<string, number | null>();
  const packs = [...new Set(rows.map((r) => r.pack_id).filter(Boolean))].slice(
    0,
    5,
  );
  for (const pack of packs) {
    const r = await smsGet<Report[]>(
      `/v1/send/pack/${encodeURIComponent(pack)}`,
    );
    if (r.ok && Array.isArray(r.data))
      for (const m of r.data)
        if (m.messageId != null)
          states.set(String(m.messageId), m.deliveryState ?? null);
  }
  for (const row of rows.filter((r) => !r.pack_id).slice(0, 20)) {
    const r = await smsGet<Report>(
      `/v1/send/${encodeURIComponent(row.message_id)}`,
    );
    if (r.ok && r.data)
      states.set(row.message_id, r.data.deliveryState ?? null);
  }
  let changed = 0;
  const touched = new Set<number>();
  for (const row of rows) {
    if (!states.has(row.message_id)) {
      await pool.query("UPDATE sms_logs SET updated_at = now() WHERE id = $1", [
        row.id,
      ]); // نوبت بررسی بعدی
      continue;
    }
    const ds = states.get(row.message_id) ?? null;
    const st = statusFromDelivery(ds);
    await pool.query(
      `UPDATE sms_logs SET status = coalesce($2, status), delivery_state = $3, updated_at = now(),
         error = CASE WHEN $2 = 'failed' THEN 'عدم تحویل به گوشی (گزارش sms.ir)' ELSE error END
       WHERE id = $1 AND status = 'accepted'`,
      [row.id, st, ds],
    );
    if (st) {
      changed++;
      if (row.campaign_id) touched.add(row.campaign_id);
    }
  }
  for (const id of touched) await refreshCampaign(id);
  return changed;
}

/** درخواست‌های «خبرم کن» در انتظارِ یک محصول (همه‌ی شماره‌ها) */
export async function pendingStockRecipients(
  productId: number,
): Promise<Recipient[]> {
  const rows = await db
    .select({ id: stockNotifications.id, phone: stockNotifications.phone })
    .from(stockNotifications)
    .where(
      and(
        eq(stockNotifications.productId, productId),
        isNull(stockNotifications.notifiedAt),
      ),
    );
  return rows.map((r) => ({ phone: r.phone, notifyId: r.id }));
}

/** شمار کمپین‌های فعال (برای نمایش و تازه‌سازی خودکار صفحه) */
export async function runningCount() {
  const [r] = await db
    .select({ n: count() })
    .from(smsCampaigns)
    .where(inArray(smsCampaigns.status, ["queued", "running"]));
  return r.n;
}
