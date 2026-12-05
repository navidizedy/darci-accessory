"use client";

import { adminReplyTicket, createTicket, replyTicket } from "@/app/actions/tickets";
import { DEPARTMENTS, TICKET_PRIORITY } from "@/lib/format";
import { FieldError, FormMessage, useFormAction } from "./FormKit";

export const FILE_HINT = "jpg، png، pdf یا zip تا ۵ مگابایت";

export function NewTicketForm() {
  const { state, pending, formProps } = useFormAction(createTicket, { resetOnSuccess: true });
  const v = (k: string, d = "") => state?.values?.[k] ?? d;
  return (
    <form {...formProps} className="v-pbox-form">
      <div className="v-grid2">
        <label className="v-field">
          <span className="l">موضوع</span>
          <input name="subject" className="v-in" maxLength={120} defaultValue={v("subject")} />
          <FieldError state={state} name="subject" />
        </label>
        <label className="v-field">
          <span className="l">بخش</span>
          <select name="department" className="v-in" defaultValue={v("department", "support")}>
            {Object.entries(DEPARTMENTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <FieldError state={state} name="department" />
        </label>
      </div>
      <label className="v-field">
        <span className="l">اولویت</span>
        <select name="priority" className="v-in" defaultValue={v("priority", "normal")}>
          {Object.entries(TICKET_PRIORITY).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <FieldError state={state} name="priority" />
      </label>
      <label className="v-field">
        <span className="l">متن پیام</span>
        <textarea name="body" className="v-in" rows={5} maxLength={2000} placeholder="مشکل یا سؤالتان را بنویسید…" defaultValue={v("body")} />
        <FieldError state={state} name="body" />
      </label>
      <label className="v-field">
        <span className="l">پیوست (اختیاری)</span>
        <input type="file" name="file" className="v-in v-file" accept=".jpg,.jpeg,.png,.pdf,.zip" />
        <span className="hint">{FILE_HINT}</span>
        <FieldError state={state} name="file" />
      </label>
      <button className="v-btn" disabled={pending}>{pending ? "در حال ارسال…" : "ارسال تیکت"}</button>
      <div style={{ marginTop: 10 }}><FormMessage state={state} /></div>
    </form>
  );
}

export function ReplyForm({ ticketId, admin = false }: { ticketId: number; admin?: boolean }) {
  const { state, pending, formProps } = useFormAction(admin ? adminReplyTicket : replyTicket, { resetOnSuccess: true });
  if (admin) {
    return (
      <form {...formProps} className="grid gap-3">
        <input type="hidden" name="id" value={ticketId} />
        <textarea name="body" rows={5} maxLength={2000} placeholder="پاسخ خود را بنویسید…" defaultValue={state?.values?.body ?? ""} className="w-full border border-bone bg-white p-3 text-sm leading-7 outline-none focus:border-ink" />
        <FieldError state={state} name="body" />
        <input type="file" name="file" accept=".jpg,.jpeg,.png,.pdf,.zip" className="w-full border border-bone bg-white p-2 text-sm" />
        <span className="text-xs text-ash">{FILE_HINT}</span>
        <FieldError state={state} name="file" />
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-sm !h-10" disabled={pending}>{pending ? "در حال ارسال…" : "ارسال پاسخ"}</button>
          <label className="flex items-center gap-2 text-sm text-ash"><input type="checkbox" name="close" value="1" /> بستن تیکت پس از پاسخ</label>
          <FormMessage state={state} admin />
        </div>
      </form>
    );
  }
  return (
    <form {...formProps} className="v-pbox-form">
      <input type="hidden" name="id" value={ticketId} />
      <label className="v-field">
        <span className="l">پاسخ شما</span>
        <textarea name="body" className="v-in" rows={4} maxLength={2000} defaultValue={state?.values?.body ?? ""} />
        <FieldError state={state} name="body" />
      </label>
      <label className="v-field">
        <span className="l">پیوست (اختیاری)</span>
        <input type="file" name="file" className="v-in v-file" accept=".jpg,.jpeg,.png,.pdf,.zip" />
        <span className="hint">{FILE_HINT}</span>
        <FieldError state={state} name="file" />
      </label>
      <button className="v-btn" disabled={pending}>{pending ? "در حال ارسال…" : "ارسال پاسخ"}</button>
      <div style={{ marginTop: 10 }}><FormMessage state={state} /></div>
    </form>
  );
}
