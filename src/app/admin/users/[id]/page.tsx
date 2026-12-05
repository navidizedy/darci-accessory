import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { addresses, orders, tickets, users } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Kpi, KpiGrid } from "@/components/admin/ReportUI";
import { StatusBadge } from "@/components/StatusBadge";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { requireAdmin } from "@/lib/auth";
import { toggleBlock } from "@/app/actions/admins";
import { ROLE_LABEL, canToggleBlock, canViewUser } from "@/lib/roles";
import { getUserClub } from "@/lib/club";
import { PAYMENT_STATUSES, TICKET_STATUS, formatDate, formatDateTime, formatPrice, parseId, toFa } from "@/lib/format";

export const metadata: Metadata = { title: "پروفایل مشتری" };
export const dynamic = "force-dynamic";

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-bone py-2.5 text-sm last:border-0"><dt className="text-ash">{k}</dt><dd className="text-end">{v || "—"}</dd></div>
);

export default async function AdminUser({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const uid = parseId((await params).id);
  if (!uid) notFound();
  const [u] = await db.select().from(users).where(eq(users.id, uid)).limit(1);
  // مدیر معمولی حق دیدن (و تغییر) اطلاعات مدیران و مالک سیستم را ندارد
  if (!u || !canViewUser(me, u)) notFound();
  const [club, ords, tks, addrs] = await Promise.all([
    getUserClub(uid),
    db.select().from(orders).where(eq(orders.userId, uid)).orderBy(desc(orders.createdAt)).limit(20),
    db.select().from(tickets).where(eq(tickets.userId, uid)).orderBy(desc(tickets.updatedAt)).limit(10),
    db.select().from(addresses).where(eq(addresses.userId, uid)),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/users" className="link-u text-xs text-ash">← بازگشت به کاربران</Link>
          <div className="mt-3 flex items-center gap-3">
            <UserAvatar src={u.avatar} name={u.name} size={56} />
            <h1 className="text-2xl font-light">{u.name}</h1>
          </div>
          <p className="mt-1 text-sm text-ash" dir="ltr" style={{ textAlign: "right" }}>{toFa(u.phone)}</p>
        </div>
        {canToggleBlock(me, u) && (
          <form action={toggleBlock}>
            <input type="hidden" name="id" value={u.id} />
            <ConfirmButton message={u.isBlocked ? "مسدودیت برداشته شود؟" : "این کاربر مسدود شود؟"} className="btn btn-outline btn-sm">{u.isBlocked ? "رفع مسدودی" : "مسدود کردن"}</ConfirmButton>
          </form>
        )}
      </div>

      <KpiGrid>
        <Kpi label="مجموع خرید موفق (تومان)" value={formatPrice(club.spent)} sub={`${toFa(club.count)} سفارش پرداخت‌شده`} />
        <Kpi label="میانگین سفارش (تومان)" value={formatPrice(club.count ? Math.round(club.spent / club.count) : 0)} />
        <Kpi label="لیگ کلاب مشتریان" value={club.level?.name ?? "بدون لیگ"} sub={club.percent ? `${toFa(club.percent)}٪ تخفیف خودکار` : undefined} />
        <Kpi label="سود از تخفیف کلاب (تومان)" value={formatPrice(club.saved)} />
      </KpiGrid>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.5fr]">
        <div className="space-y-6">
          <Card title="اطلاعات حساب">
            <dl className="px-5 py-2">
              <Row k="نقش" v={ROLE_LABEL[u.role] ?? u.role} />
              <Row k="وضعیت" v={<span className={u.isBlocked ? "text-red-600" : "text-emerald-700"}>{u.isBlocked ? "مسدود" : "فعال"}</span>} />
              <Row k="ایمیل" v={u.email} />
              <Row k="نام کاربری" v={u.username} />
              <Row k="کد ملی" v={u.nationalCode ? toFa(u.nationalCode) : ""} />
              <Row k="پیامک تبلیغاتی" v={<span className={u.smsOptOut ? "text-red-600" : "text-emerald-700"}>{u.smsOptOut ? "دریافت نمی‌کند (انصراف داده)" : "دریافت می‌کند"}</span>} />
              <Row k="تاریخ تولد" v={u.birthDate ? toFa(u.birthDate) : ""} />
              <Row k="تاریخ عضویت" v={formatDate(u.createdAt)} />
            </dl>
          </Card>
          <Card title={`آدرس‌ها (${toFa(addrs.length)})`}>
            {addrs.length === 0 ? <p className="p-5 text-sm text-ash">آدرسی ثبت نشده است.</p> : (
              <ul className="divide-y divide-bone">
                {addrs.map((a) => (
                  <li key={a.id} className="p-5 text-sm leading-7">
                    <p className="font-medium">{a.title || a.receiver}{a.isDefault && <span className="ms-2 bg-linen px-2 py-0.5 text-xs">پیش‌فرض</span>}</p>
                    <p className="text-ash">{a.province}، {a.city}، {a.address}</p>
                    <p className="text-xs text-mist">{a.receiver} · {toFa(a.phone)}{a.postalCode ? ` · کد پستی ${toFa(a.postalCode)}` : ""}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="سفارش‌های اخیر">
            <div className="overflow-x-auto">
              <table className="admin-table w-full">
                <thead><tr><th>کد</th><th>تاریخ</th><th>مبلغ (تومان)</th><th>پرداخت</th><th>وضعیت</th></tr></thead>
                <tbody>
                  {ords.map((o) => (
                    <tr key={o.id}>
                      <td><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.code}</Link></td>
                      <td className="whitespace-nowrap text-xs text-ash">{formatDateTime(o.createdAt)}</td>
                      <td className="tabular-nums">{formatPrice(o.total)}</td>
                      <td className="text-xs text-ash">{PAYMENT_STATUSES[o.paymentStatus] ?? o.paymentStatus}</td>
                      <td><StatusBadge status={o.status} /></td>
                    </tr>
                  ))}
                  {ords.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-ash">سفارشی ثبت نشده است.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title="تیکت‌ها">
            <ul className="divide-y divide-bone">
              {tks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <Link href={`/admin/tickets/${t.id}`} className="hover:underline">{t.subject}</Link>
                  <span className="shrink-0 text-xs text-ash">{TICKET_STATUS[t.status]?.[0] ?? t.status}</span>
                </li>
              ))}
              {tks.length === 0 && <li className="p-5 text-sm text-ash">تیکتی ثبت نشده است.</li>}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
