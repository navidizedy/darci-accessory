import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { ticketMessages, tickets, users } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ReplyForm } from "@/components/TicketParts";
import { TicketThread } from "@/components/TicketThread";
import { adminDeleteTicket, adminSetTicketStatus } from "@/app/actions/tickets";
import { DEPARTMENT_LABELS, PRIORITY_LABELS, TICKET_STATUS, formatDateTime, parseId, toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "تیکت" };

export default async function AdminTicket({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = parseId((await params).id);
  if (!id) notFound();
  const [row] = await db
    .select({ t: tickets, name: users.name, phone: users.phone })
    .from(tickets)
    .innerJoin(users, eq(users.id, tickets.userId))
    .where(eq(tickets.id, id))
    .limit(1);
  if (!row) notFound();
  const { t } = row;
  const msgs = await db.select().from(ticketMessages).where(eq(ticketMessages.ticketId, id)).orderBy(asc(ticketMessages.createdAt), asc(ticketMessages.id));
  const [sl] = TICKET_STATUS[t.status] ?? [t.status];
  const [pl] = PRIORITY_LABELS[t.priority] ?? [t.priority];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin/tickets" className="text-sm text-ash hover:text-ink">← بازگشت به تیکت‌ها</Link>
          <h1 className="mt-2 text-2xl font-light">{t.subject}</h1>
          <p className="mt-1 text-sm text-ash">
            #{toFa(t.id)} · {row.name} · <span dir="ltr">{toFa(row.phone)}</span> · {DEPARTMENT_LABELS[t.department] ?? t.department} · اولویت {pl} · {formatDateTime(t.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ash">وضعیت: {sl}</span>
          {t.status !== "closed" ? (
            <form action={adminSetTicketStatus}>
              <input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="closed" />
              <button className="btn btn-outline btn-sm !h-9">بستن تیکت</button>
            </form>
          ) : (
            <form action={adminSetTicketStatus}>
              <input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="open" />
              <button className="btn btn-outline btn-sm !h-9">بازکردن مجدد</button>
            </form>
          )}
          <form action={adminDeleteTicket}>
            <input type="hidden" name="id" value={t.id} />
            <ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این تیکت برای همیشه حذف شود؟" className="btn btn-outline btn-sm !h-9 !text-red-600">حذف</ConfirmButton>
          </form>
        </div>
      </div>
      <Card title="گفتگو">
        <div className="p-5">
          <TicketThread messages={msgs} viewer="admin" />
        </div>
      </Card>
      <Card title="ارسال پاسخ">
        <div className="p-5"><ReplyForm ticketId={t.id} admin /></div>
      </Card>
    </div>
  );
}
