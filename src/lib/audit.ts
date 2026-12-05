import { headers } from "next/headers";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";

type Exec = Pick<typeof db, "insert">;
export type AuditActor = { id: number; name: string; role: string };
export type AuditEntry = {
  action: string;
  targetType?: string;
  targetId?: number | null;
  targetLabel?: string;
  details?: Record<string, unknown>;
};

async function requestIp(): Promise<string> {
  try {
    const h = await headers();
    return (h.get("x-real-ip")?.trim() || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local").slice(0, 64);
  } catch {
    return "";
  }
}

/**
 * ثبت یک رویداد در Audit Log. برای عملیات حساس باید با همان تراکنشِ عملیات (exec = tx) صدا زده شود
 * تا «عملیات و لاگ آن» هر دو انجام شوند یا هیچ‌کدام.
 */
export async function logAudit(exec: Exec, actor: AuditActor | null, e: AuditEntry) {
  await exec.insert(auditLogs).values({
    actorId: actor?.id ?? null,
    actorName: (actor?.name ?? "سیستم").slice(0, 120),
    actorRole: actor?.role ?? "system",
    action: e.action,
    targetType: e.targetType ?? "",
    targetId: e.targetId ?? null,
    targetLabel: (e.targetLabel ?? "").slice(0, 200),
    details: e.details ?? {},
    ip: await requestIp(),
  });
}

/** برای رویدادهای عمومی/اطلاعاتی: خطا در ثبت لاگ نباید عملیات اصلی را از کار بیندازد */
export async function logAuditSafe(actor: AuditActor | null, e: AuditEntry) {
  try {
    await logAudit(db, actor, e);
  } catch (err) {
    console.error("[audit] ثبت لاگ ناموفق بود:", err instanceof Error ? err.message : err);
  }
}
