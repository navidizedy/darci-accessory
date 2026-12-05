import { formatDateTime } from "@/lib/format";
import type { TicketMessage } from "@/db/schema";

/** گفتگوی یک تیکت (برای کاربر و مدیر مشترک است) */
export function TicketThread({ messages, viewer }: { messages: TicketMessage[]; viewer: "user" | "admin" }) {
  return (
    <div className="v-thread">
      {messages.map((m) => {
        const mine = viewer === "admin" ? m.isAdmin : !m.isAdmin;
        const who = m.isAdmin ? "پشتیبانی" : viewer === "admin" ? "کاربر" : "شما";
        return (
          <div key={m.id} className={`msg ${mine ? "mine" : "theirs"}`}>
            <div className="meta"><b>{who}</b><span>{formatDateTime(m.createdAt)}</span></div>
            <p>{m.body}</p>
            {m.attachment && (
              <a className="att" href={`/api/tickets/file/${m.id}`} download>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m21 12-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8L13.2 4a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6L14.5 8" /></svg>
                {m.attachmentName || "پیوست"}
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}
