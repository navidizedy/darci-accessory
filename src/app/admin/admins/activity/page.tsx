import Link from "next/link";
import type { Metadata } from "next";
import { and, count, desc, eq, inArray, like, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { Card, ParamSelect } from "@/components/admin/AdminUI";
import { Pagination } from "@/components/Pagination";
import { requireSuperAdmin } from "@/lib/auth";
import { auditLabel, isSensitiveAction } from "@/lib/audit-labels";
import { ROLE_LABEL } from "@/lib/roles";
import { formatDateTime, toFa } from "@/lib/format";

export const metadata: Metadata = { title: "فعالیت مدیران" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AdminActivity({ searchParams }: { searchParams: Promise<SP> }) {
  await requireSuperAdmin("admins-activity");
  const sp = await searchParams;

  const staff = await db
    .select({ id: users.id, name: users.name, role: users.role })
    .from(users)
    .where(inArray(users.role, ["admin", "super_admin"]))
    .orderBy(users.name);

  const conds: (SQL | undefined)[] = [];
  const adminId = Number(one(sp.admin));
  if (Number.isInteger(adminId) && adminId > 0) conds.push(eq(auditLogs.actorId, adminId));
  const type = one(sp.type);
  if (type === "sensitive") conds.push(or(like(auditLogs.action, "staff.%"), like(auditLogs.action, "user.%"), like(auditLogs.action, "security.%"), like(auditLogs.action, "owner.%")));
  else if (type === "activity") conds.push(like(auditLogs.action, "admin.%"));
  else if (type === "login") conds.push(eq(auditLogs.action, "auth.login"));
  const where = and(...conds);

  const pageSize = 30;
  const [{ total }] = await db.select({ total: count() }).from(auditLogs).where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(one(sp.page)) || 1), pageCount);
  const rows = await db
    .select()
    .from(auditLogs)
    .where(where)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/admins" className="link-u text-xs text-ash">← بازگشت به مدیریت مدیران</Link>
        <h1 className="mt-3 text-2xl font-light">فعالیت مدیران</h1>
        <p className="mt-1 text-sm text-ash">{toFa(total)} رویداد ثبت‌شده · گزارش فقط‌افزودنی است و قابل ویرایش یا حذف نیست.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ParamSelect param="admin" label="همه‌ی مدیران" options={staff.map((s) => ({ value: String(s.id), label: `${s.name} (${ROLE_LABEL[s.role] ?? s.role})` }))} />
        <ParamSelect param="type" label="همه‌ی رویدادها" options={[{ value: "sensitive", label: "عملیات حساس مدیریتی" }, { value: "activity", label: "فعالیت‌های پنل" }, { value: "login", label: "ورودها" }]} />
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>زمان</th><th>مدیر</th><th>رویداد</th><th>هدف</th><th>جزئیات</th><th>آی‌پی</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const sensitive = isSensitiveAction(r.action);
                const det = Object.entries(r.details ?? {}).map(([k, v]) => `${k}: ${String(v)}`).join("، ");
                return (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap text-xs text-ash">{formatDateTime(r.createdAt)}</td>
                    <td>
                      <p className="font-medium">{r.actorName}</p>
                      <p className="text-xs text-mist">{ROLE_LABEL[r.actorRole] ?? r.actorRole}</p>
                    </td>
                    <td><span className={sensitive ? (r.action === "security.denied" ? "font-medium text-red-600" : "font-medium") : ""}>{auditLabel(r.action)}</span></td>
                    <td className="text-xs text-ash">{r.targetLabel || (r.targetId ? `#${toFa(r.targetId)}` : "—")}</td>
                    <td className="max-w-64 truncate text-xs text-mist" title={det} dir="auto">{det || "—"}</td>
                    <td className="text-xs text-mist" dir="ltr">{r.ip}</td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={6} className="py-14 text-center text-ash">رویدادی پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination basePath="/admin/admins/activity" params={sp} page={page} pageCount={pageCount} variant="admin" />
    </div>
  );
}
