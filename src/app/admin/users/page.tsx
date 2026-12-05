import Link from "next/link";
import type { Metadata } from "next";
import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { orders, users } from "@/db/schema";
import { Card, ParamSelect, SearchInput } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Pagination } from "@/components/Pagination";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { requireAdmin } from "@/lib/auth";
import { promoteToAdmin, toggleBlock } from "@/app/actions/admins";
import { ROLE_LABEL, canPromote, canToggleBlock, isSuperAdmin } from "@/lib/roles";
import { escapeLike } from "@/lib/queries";
import { formatDate, formatPrice, normalizeFa, toFa } from "@/lib/format";

export const metadata: Metadata = { title: "کاربران" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AdminUsers({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const conds: (SQL | undefined)[] = [];
  const q = one(sp.q);
  if (q) {
    const t = `%${escapeLike(normalizeFa(q))}%`;
    conds.push(or(ilike(users.name, t), ilike(users.phone, t), ilike(users.email, t)));
  }
  const role = one(sp.role);
  const isOwner = isSuperAdmin(me.role);
  // مدیر معمولی فقط مشتری‌ها را می‌بیند (در سمت سرور اعمال می‌شود، نه فقط در ظاهر)
  if (!isOwner) conds.push(eq(users.role, "customer"));
  else if (role === "admin" || role === "customer" || role === "super_admin") conds.push(eq(users.role, role));
  const st = one(sp.status);
  if (st === "blocked") conds.push(eq(users.isBlocked, true));
  if (st === "active") conds.push(eq(users.isBlocked, false));
  const where = and(...conds);

  const spent = sql<number>`coalesce(sum(${orders.total}) filter (where ${orders.paymentStatus} = 'paid'), 0)`.mapWith(Number);
  const cnt = sql<number>`count(${orders.id})`.mapWith(Number);
  const sort = one(sp.sort);
  const order = sort === "spent" ? desc(spent) : sort === "orders" ? desc(cnt) : sort === "oldest" ? asc(users.createdAt) : sort === "name" ? asc(users.name) : desc(users.createdAt);

  const pageSize = 12;
  const [{ total }] = await db.select({ total: count() }).from(users).where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(one(sp.page)) || 1), pageCount);
  const rows = await db
    .select({ u: users, orders: cnt, spent })
    .from(users)
    .leftJoin(orders, eq(orders.userId, users.id))
    .where(where)
    .groupBy(users.id)
    .orderBy(order, desc(users.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">کاربران</h1>
        <p className="mt-1 text-sm text-ash">{toFa(total)} کاربر · <Link href="/admin/reports/export?type=users" prefetch={false} className="underline">دریافت خروجی اکسل</Link></p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="نام، موبایل یا ایمیل…" />
        {isOwner && <ParamSelect param="role" label="همه نقش‌ها" options={[{ value: "customer", label: "مشتری" }, { value: "admin", label: "مدیر" }, { value: "super_admin", label: "مالک سیستم" }]} />}
        <ParamSelect param="status" label="همه وضعیت‌ها" options={[{ value: "active", label: "فعال" }, { value: "blocked", label: "مسدود" }]} />
        <ParamSelect param="sort" label="جدیدترین" options={[{ value: "oldest", label: "قدیمی‌ترین" }, { value: "spent", label: "بیشترین خرید" }, { value: "orders", label: "بیشترین سفارش" }, { value: "name", label: "نام" }]} />
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="admin-table w-full">
            <thead><tr><th>کاربر</th><th>موبایل</th><th>تعداد سفارش</th><th>مجموع خرید (تومان)</th><th>عضویت</th><th>وضعیت</th><th /></tr></thead>
            <tbody>
              {rows.map(({ u, orders: oc, spent: sp2 }) => (
                <tr key={u.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <UserAvatar src={u.avatar} name={u.name} size={36} />
                      <div>
                        <p className="font-medium">{u.name}</p>
                        <p className="text-xs text-mist" dir="ltr" style={{ textAlign: "right" }}>{u.email ?? ""}</p>
                      </div>
                    </div>
                  </td>
                  <td dir="ltr" className="text-right text-ash">{toFa(u.phone)}</td>
                  <td>{toFa(oc)}</td>
                  <td className="tabular-nums">{formatPrice(sp2)}</td>
                  <td className="whitespace-nowrap text-xs text-ash">{formatDate(u.createdAt)}</td>
                  <td>
                    <div className="flex flex-col items-start gap-1 text-xs">
                      {u.role !== "customer" && <span className="bg-ink px-2 py-0.5 text-paper">{ROLE_LABEL[u.role] ?? u.role}</span>}
                      <span className={u.isBlocked ? "text-red-600" : "text-emerald-700"}>{u.isBlocked ? "مسدود" : "فعال"}</span>
                    </div>
                  </td>
                  <td>
                    <div className="flex justify-end gap-3 text-xs">
                      <Link href={`/admin/users/${u.id}`} className="text-ash hover:text-ink">جزئیات</Link>
                      {canToggleBlock(me, u) && (
                        <form action={toggleBlock}><input type="hidden" name="id" value={u.id} /><ConfirmButton message={u.isBlocked ? "مسدودیت برداشته شود؟" : "این کاربر مسدود شود؟"} className="text-ash hover:text-ink">{u.isBlocked ? "رفع مسدودی" : "مسدود"}</ConfirmButton></form>
                      )}
                      {canPromote(me, u) && (
                        <form action={promoteToAdmin}><input type="hidden" name="id" value={u.id} /><ConfirmButton message="دسترسی مدیریت به این کاربر داده شود؟" className="text-ash hover:text-ink">ارتقا به مدیر</ConfirmButton></form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={7} className="py-14 text-center text-ash">کاربری پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination basePath="/admin/users" params={sp} page={page} pageCount={pageCount} variant="admin" />
    </div>
  );
}
