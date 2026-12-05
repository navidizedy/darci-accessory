"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { ticketMessages, tickets } from "@/db/schema";
import { getSessionUser, rateLimit, requireAdminAction } from "@/lib/auth";
import { DEPARTMENTS, TICKET_PRIORITY } from "@/lib/format";
import { saveTicketFile } from "@/lib/tickets";
import { Check, cleanLine, cleanText, field, parseInteger, type ActionState } from "@/lib/validation";

const tid = (fd: FormData) => {
  const v = parseInteger(field(fd, "id"));
  return Number.isInteger(v) && v > 0 ? v : 0;
};

function refresh(id?: number) {
  revalidatePath("/panel/tickets");
  if (id) revalidatePath(`/panel/tickets/${id}`);
  revalidatePath("/admin", "layout");
}

/* ---------------- کاربر ---------------- */

export async function createTicket(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await getSessionUser();
  if (!me) return { ok: false, message: "ابتدا وارد شوید." };
  const c = new Check();
  const subject = c.keep("subject", cleanLine(field(fd, "subject"), 120));
  const department = c.keep("department", field(fd, "department"));
  const priority = c.keep("priority", field(fd, "priority"));
  const body = c.keep("body", cleanText(field(fd, "body"), 2000));
  if (!subject) c.fail("subject", "موضوع را وارد کنید.");
  else c.length("subject", subject, "موضوع", 3, 120);
  if (!DEPARTMENTS[department]) c.fail("department", "بخش نامعتبر است.");
  if (!TICKET_PRIORITY[priority]) c.fail("priority", "اولویت نامعتبر است.");
  if (!body) c.fail("body", "متن پیام را وارد کنید.");
  else c.length("body", body, "متن پیام", 10, 2000);
  if (!c.ok) return c.result();
  if (!(await rateLimit(`ticket:${me.id}`, 6, 60 * 60 * 1000)))
    return { ok: false, message: "تعداد تیکت‌های ارسالی بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.", values: c.values };

  const file = await saveTicketFile(fd.get("file"));
  if (!file.ok) return { ok: false, message: file.message, errors: { file: file.message }, values: c.values };

  const [t] = await db.insert(tickets).values({ userId: me.id, subject, department, priority }).returning({ id: tickets.id });
  await db.insert(ticketMessages).values({ ticketId: t.id, isAdmin: false, body, attachment: file.file, attachmentName: file.name });
  refresh();
  return { ok: true, message: "تیکت شما ثبت شد. پس از بررسی پاسخ می‌دهیم." };
}

export async function replyTicket(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await getSessionUser();
  if (!me) return { ok: false, message: "ابتدا وارد شوید." };
  const id = tid(fd);
  const c = new Check();
  const body = c.keep("body", cleanText(field(fd, "body"), 2000));
  if (!body) c.fail("body", "متن پیام را وارد کنید.");
  if (!c.ok) return c.result();
  const [t] = await db.select().from(tickets).where(and(eq(tickets.id, id), eq(tickets.userId, me.id))).limit(1);
  if (!t) return { ok: false, message: "تیکت پیدا نشد." };
  if (t.status === "closed") return { ok: false, message: "این تیکت بسته شده است. برای موضوع جدید، تیکت تازه ثبت کنید.", values: c.values };
  if (!(await rateLimit(`ticket-reply:${me.id}`, 20, 60 * 60 * 1000)))
    return { ok: false, message: "تعداد پیام‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.", values: c.values };
  const file = await saveTicketFile(fd.get("file"));
  if (!file.ok) return { ok: false, message: file.message, errors: { file: file.message }, values: c.values };
  await db.insert(ticketMessages).values({ ticketId: id, isAdmin: false, body, attachment: file.file, attachmentName: file.name });
  await db.update(tickets).set({ status: "open", updatedAt: new Date() }).where(eq(tickets.id, id));
  refresh(id);
  return { ok: true, message: "پیام شما ارسال شد." };
}

export async function closeMyTicket(fd: FormData) {
  const me = await getSessionUser();
  if (!me) return;
  const id = tid(fd);
  if (!id) return;
  await db.update(tickets).set({ status: "closed", updatedAt: new Date() }).where(and(eq(tickets.id, id), eq(tickets.userId, me.id)));
  refresh(id);
}

/* ---------------- مدیر ---------------- */

export async function adminReplyTicket(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdminAction("adminReplyTicket");
  const id = tid(fd);
  const c = new Check();
  const body = c.keep("body", cleanText(field(fd, "body"), 2000));
  if (!body) c.fail("body", "متن پاسخ را وارد کنید.");
  if (!c.ok) return c.result();
  const [t] = await db.select({ id: tickets.id }).from(tickets).where(eq(tickets.id, id)).limit(1);
  if (!t) return { ok: false, message: "تیکت پیدا نشد." };
  const file = await saveTicketFile(fd.get("file"));
  if (!file.ok) return { ok: false, message: file.message, errors: { file: file.message }, values: c.values };
  await db.insert(ticketMessages).values({ ticketId: id, isAdmin: true, body, attachment: file.file, attachmentName: file.name });
  await db.update(tickets).set({ status: fd.get("close") ? "closed" : "answered", updatedAt: new Date() }).where(eq(tickets.id, id));
  refresh(id);
  revalidatePath(`/admin/tickets/${id}`);
  return { ok: true, message: "پاسخ ارسال شد." };
}

export async function adminSetTicketStatus(fd: FormData) {
  await requireAdminAction("adminSetTicketStatus");
  const id = tid(fd);
  const status = field(fd, "status");
  if (!id || !["open", "answered", "closed"].includes(status)) return;
  await db.update(tickets).set({ status, updatedAt: new Date() }).where(eq(tickets.id, id));
  refresh(id);
  revalidatePath(`/admin/tickets/${id}`);
  revalidatePath("/admin/tickets");
}

export async function adminDeleteTicket(fd: FormData) {
  await requireAdminAction("adminDeleteTicket");
  const id = tid(fd);
  if (!id) return;
  await db.delete(tickets).where(eq(tickets.id, id));
  refresh(id);
  revalidatePath("/admin/tickets");
}
