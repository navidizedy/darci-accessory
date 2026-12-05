import Link from "next/link";
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { DEPARTMENT_LABELS, TICKET_STATUS, formatDate, toFa } from "@/lib/format";
import { NewTicketForm } from "@/components/TicketParts";

export const metadata: Metadata = { title: "تیکت پشتیبانی" };

export default async function TicketsPage() {
  const user = await requireUser("/panel/tickets");
  const rows = await db.select().from(tickets).where(eq(tickets.userId, user.id)).orderBy(desc(tickets.updatedAt));
  return (
    <>
      <div className="v-box v-pbox">
        <h1 className="v-ptitle">تیکت‌های من</h1>
        {rows.length === 0 ? (
          <p className="v-tempty">تیکتی ثبت نشده است.</p>
        ) : (
          <div className="v-tlist">
            {rows.map((t) => {
              const [label, tone] = TICKET_STATUS[t.status] ?? [t.status, ""];
              return (
                <Link key={t.id} href={`/panel/tickets/${t.id}`} className="v-trow">
                  <div>
                    <b>{t.subject}</b>
                    <small>#{toFa(t.id)} · {DEPARTMENT_LABELS[t.department] ?? t.department} · {formatDate(t.updatedAt)}</small>
                  </div>
                  <span className={`v-pill ${tone}`}>{label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
      <div className="v-box v-pbox">
        <h2 className="v-ptitle">تیکت جدید</h2>
        <NewTicketForm />
      </div>
    </>
  );
}
