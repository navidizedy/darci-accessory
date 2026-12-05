import Link from "next/link";
import type { Metadata } from "next";
import { and, asc, desc, inArray, like, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { AdminCreateForm } from "@/components/admin/AdminCreateForm";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { requireSuperAdmin } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { revokeAdmin, setAdminBlocked } from "@/app/actions/admins";
import { formatDate, formatDateTime, toFa } from "@/lib/format";

export const metadata: Metadata = { title: "مدیریت مدیران" };
export const dynamic = "force-dynamic";

export default async function AdminsPage() {
  const me = await requireSuperAdmin("admins-page");

  const rows = await db
    .select()
    .from(users)
    .where(inArray(users.role, ["admin", "super_admin"]))
    .orderBy(sql`case when ${users.role} = 'super_admin' then 0 else 1 end`, asc(users.createdAt), desc(users.id));

  const ids = rows.map((r) => r.id);
  const acts = ids.length
    ? await db
        .select({
          actorId: auditLogs.actorId,
          n: sql<number>`count(*)`.mapWith(Number),
          last: sql<Date | null>`max(${auditLogs.createdAt})`.mapWith((v) => (v ? new Date(v) : null)),
        })
        .from(auditLogs)
        .where(and(inArray(auditLogs.actorId, ids), like(auditLogs.action, "admin.%")))
        .groupBy(auditLogs.actorId)
    : [];
  const actMap = new Map(acts.map((a) => [a.actorId, a]));
  const admins = rows.filter((r) => r.role === "admin");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">مدیریت مدیران</h1>
        <p className="mt-1 text-sm text-ash">
          {toFa(admins.length)} مدیر · این بخش فقط برای مالک سیستم در دسترس است ·{" "}
          <Link href="/admin/admins/activity" className="underline">مشاهده‌ی گزارش فعالیت‌ها</Link>
        </p>
      </div>

      <Card title="ساخت مدیر جدید">
        <AdminCreateForm />
      </Card>

      <Card title="مدیران و مالک سیستم">
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>نام</th><th>موبایل</th><th>نقش</th><th>وضعیت</th><th>عضویت</th><th>آخرین فعالیت</th><th /></tr></thead>
            <tbody>
              {rows.map((u) => {
                const a = actMap.get(u.id);
                const isAdmin = u.role === "admin";
                return (
                  <tr key={u.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <UserAvatar src={u.avatar} name={u.name} size={36} />
                        <div>
                          <p className="font-medium">{u.name}{u.id === me.id && <span className="ms-2 text-xs text-mist">(شما)</span>}</p>
                          <p className="text-xs text-mist" dir="ltr" style={{ textAlign: "right" }}>{u.username ?? ""}</p>
                        </div>
                      </div>
                    </td>
                    <td dir="ltr" className="text-right text-ash">{toFa(u.phone)}</td>
                    <td><span className={`px-2 py-0.5 text-xs ${u.role === "super_admin" ? "bg-ink text-paper" : "bg-linen"}`}>{ROLE_LABEL[u.role] ?? u.role}</span></td>
                    <td><span className={`text-xs ${u.isBlocked ? "text-red-600" : "text-emerald-700"}`}>{u.isBlocked ? "مسدود" : "فعال"}</span></td>
                    <td className="whitespace-nowrap text-xs text-ash">{formatDate(u.createdAt)}</td>
                    <td className="whitespace-nowrap text-xs text-ash">{a?.last ? <>{formatDateTime(a.last)}<br /><span className="text-mist">{toFa(a.n)} فعالیت</span></> : "—"}</td>
                    <td>
                      <div className="flex justify-end gap-3 text-xs">
                        <Link href={`/admin/admins/activity?admin=${u.id}`} className="text-ash hover:text-ink">فعالیت‌ها</Link>
                        {isAdmin && (
                          <>
                            <form action={setAdminBlocked}>
                              <input type="hidden" name="id" value={u.id} />
                              <input type="hidden" name="block" value={u.isBlocked ? "0" : "1"} />
                              <ConfirmButton message={u.isBlocked ? "این مدیر دوباره فعال شود؟" : "این مدیر مسدود شود؟ نشست‌های فعلی او بلافاصله باطل می‌شود."} className="text-ash hover:text-ink">{u.isBlocked ? "فعال‌سازی" : "مسدود"}</ConfirmButton>
                            </form>
                            <form action={revokeAdmin}>
                              <input type="hidden" name="id" value={u.id} />
                              <ConfirmButton tone="danger" confirmLabel="بله، لغو شود" message="دسترسی مدیریت این کاربر لغو شود؟ حساب او به مشتری تبدیل و نشست‌هایش باطل می‌شود." className="text-red-600 hover:text-red-800">لغو دسترسی</ConfirmButton>
                            </form>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={7} className="py-14 text-center text-ash">مدیری ثبت نشده است.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
