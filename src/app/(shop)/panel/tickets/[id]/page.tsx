import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { ticketMessages, tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { DEPARTMENT_LABELS, PRIORITY_LABELS, TICKET_STATUS, parseId, toFa } from "@/lib/format";
import { closeMyTicket } from "@/app/actions/tickets";
import { ReplyForm } from "@/components/TicketParts";
import { TicketThread } from "@/components/TicketThread";

export const metadata: Metadata = { title: "تیکت پشتیبانی" };

export default async function TicketDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const id = parseId(raw);
  const user = await requireUser(`/panel/tickets/${raw}`);
  if (!id) notFound();
  const [t] = await db.select().from(tickets).where(and(eq(tickets.id, id), eq(tickets.userId, user.id))).limit(1);
  if (!t) notFound();
  const msgs = await db.select().from(ticketMessages).where(eq(ticketMessages.ticketId, t.id)).orderBy(asc(ticketMessages.createdAt), asc(ticketMessages.id));
  const [label, tone] = TICKET_STATUS[t.status] ?? [t.status, ""];
  const [pl, pt] = PRIORITY_LABELS[t.priority] ?? [t.priority, ""];
  return (
    <>
      <div className="v-box v-pbox">
        <h1 className="v-ptitle" style={{ marginBottom: 10 }}>{t.subject}</h1>
        <div className="v-tmeta">
          <span className={`v-pill ${tone}`}>{label}</span>
          <span>#{toFa(t.id)}</span>
          <span>بخش: {DEPARTMENT_LABELS[t.department] ?? t.department}</span>
          <span className={`v-pill ${pt}`}>اولویت: {pl}</span>
        </div>
        <TicketThread messages={msgs} viewer="user" />
        {t.status === "closed" ? (
          <p className="v-tnote">این تیکت بسته شده است. برای موضوع جدید، یک تیکت تازه ثبت کنید.</p>
        ) : (
          <ReplyForm ticketId={t.id} />
        )}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
          <Link href="/panel/tickets" className="v-btn ghost sm">بازگشت به تیکت‌ها</Link>
          {t.status !== "closed" && (
            <form action={closeMyTicket}>
              <input type="hidden" name="id" value={t.id} />
              <button className="v-btn ghost sm">بستن تیکت</button>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
