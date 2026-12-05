import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, type User } from "@/db/schema";
import { logAuditSafe, type AuditActor } from "@/lib/audit";

/** تراکنش Drizzle (نوع پارامتر callback در db.transaction) */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** رد شدن عملیات به‌دلیل نبودِ مجوز (از کد برنامه یا تریگر دیتابیس) */
export class Denied extends Error {}

export function isPermissionError(e: unknown): boolean {
  if (e instanceof Denied) return true;
  const err = e as { code?: string; cause?: { code?: string } } | null;
  return err?.code === "42501" || err?.cause?.code === "42501";
}

export function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } } | null;
  return err?.code === "23505" || err?.cause?.code === "23505";
}

/**
 * مجوز تغییر نقش را فقط برای همین تراکنش به تریگر دیتابیس اعلام می‌کند
 * (set_config با is_local = true؛ با پایان تراکنش خودکار پاک می‌شود).
 */
export async function grantRoleAuthority(tx: Tx, authority: "super_admin" | "bootstrap") {
  await tx.execute(sql`select set_config('app.role_authority', ${authority}, true)`);
}

/**
 * اجرایِ‌دوباره‌ی بررسی بازیگر داخل تراکنش، با قفل ردیف:
 * اگر بین ورود به اکشن و اجرای تراکنش نقش/وضعیت او تغییر کرده باشد، عملیات رد می‌شود.
 */
export async function lockActor(tx: Tx, actorId: number, need: "staff" | "super_admin"): Promise<User> {
  const [a] = await tx.select().from(users).where(eq(users.id, actorId)).for("share").limit(1);
  if (!a || a.isBlocked) throw new Denied("actor invalid");
  if (need === "super_admin" ? a.role !== "super_admin" : a.role !== "admin" && a.role !== "super_admin")
    throw new Denied("actor role insufficient");
  return a;
}

export async function lockTarget(tx: Tx, targetId: number): Promise<User | null> {
  const [t] = await tx.select().from(users).where(eq(users.id, targetId)).for("update").limit(1);
  return t ?? null;
}

/** اگر خطا از نوع «عدم مجوز» بود، تلاش را در Audit Log ثبت می‌کند و true برمی‌گرداند؛ وگرنه false */
export async function reportDenied(actor: AuditActor, attempted: string, targetId: number | null, e: unknown): Promise<boolean> {
  if (!isPermissionError(e)) return false;
  await logAuditSafe(actor, {
    action: "security.denied",
    targetType: "user",
    targetId,
    details: { attempted, reason: e instanceof Error ? e.message.slice(0, 200) : "" },
  });
  return true;
}
