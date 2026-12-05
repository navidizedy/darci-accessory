"use client";

import { useActionState, useEffect, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/validation";
import { smsParts } from "@/lib/sms-vars";
import { toFa } from "@/lib/format";
import { FormMessage } from "../FormKit";

const inp = "h-11 w-full border border-bone bg-white px-3 text-sm outline-none focus:border-ink";

export type SelectorOption = { value: string; label: string; text: string };

/**
 * فرم «ارسال گروهی» (بدون قالب): متن پیام را مدیر می‌نویسد؛ همان متن برای همه‌ی گیرندگان ارسال می‌شود.
 * selector (اختیاری): انتخاب یک گزینه (مثلاً محصول) که متن پیشنهادی را پر می‌کند (تا وقتی مدیر متن را دستی تغییر نداده).
 * allowSchedule: امکان ارسال زمان‌بندی‌شده (تا ۳۶۵ روز آینده).
 */
export function BulkSendForm({
  action,
  selector,
  defaultText = "",
  allowSchedule,
  confirmMessage,
  sendLabel,
  children,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  selector?: { name: string; label: string; placeholder: string; options: SelectorOption[]; defaultValue?: string };
  defaultText?: string;
  allowSchedule?: boolean;
  confirmMessage: string;
  sendLabel: string;
  children?: ReactNode;
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [, start] = useTransition();
  const initialSel = selector?.options.find((o) => o.value === selector.defaultValue);
  const [text, setText] = useState(initialSel?.text ?? defaultText);
  const [edited, setEdited] = useState(false);
  const [schedule, setSchedule] = useState(false);
  const info = smsParts(text);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const intent = submitter?.value === "test" ? "test" : "send";
    fd.set("intent", intent);
    if (intent === "send" && !window.confirm(confirmMessage)) return;
    start(() => dispatch(fd));
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 p-5">
      {children}

      {selector && (
        <label className="block">
          <span className="mb-1.5 block text-xs text-ash">{selector.label}</span>
          <select
            name={selector.name}
            defaultValue={selector.defaultValue ?? ""}
            onChange={(e) => {
              const o = selector.options.find((x) => x.value === e.target.value);
              if (o && !edited) setText(o.text);
            }}
            className={inp}
          >
            <option value="" disabled>{selector.placeholder}</option>
            {selector.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
      )}

      <label className="block">
        <span className="mb-1.5 block text-xs text-ash">متن پیامک</span>
        <textarea
          name="message"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setEdited(true);
          }}
          rows={5}
          maxLength={500}
          placeholder="مثلاً: کد تخفیف ۲۰٪ دارکی اکسسوری: DARCI20 — فقط تا پایان هفته"
          className="w-full border border-bone bg-white p-3 text-sm leading-7 outline-none focus:border-ink"
        />
        <span className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ash">
          <span>همین متن برای همه‌ی گیرندگان ارسال می‌شود؛ نام و مقدار اختصاصی هر نفر قابل درج نیست.</span>
          <span className={info.parts > 1 ? "text-amber-700" : ""}>
            {toFa(info.length)} نویسه · {toFa(info.parts)} پیامک (هر بخش تا {toFa(info.perPart)} نویسه) — مصرف اعتبار به‌ازای هر گیرنده: {toFa(info.parts)}
          </span>
        </span>
      </label>

      {allowSchedule && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="schedule" value="1" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} /> ارسال زمان‌بندی‌شده
          </label>
          {schedule && (
            <label className="block">
              <span className="mb-1.5 block text-xs text-ash">زمان ارسال (به وقت تهران؛ از همین لحظه تا حداکثر ۳۶۵ روز آینده)</span>
              <input type="datetime-local" name="sendAt" dir="ltr" className={`${inp} w-64 text-left`} />
            </label>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 border-t border-bone pt-5">
        <label className="block">
          <span className="mb-1.5 block text-xs text-ash">ارسال آزمایشی به شماره‌ی</span>
          <input name="testPhone" dir="ltr" inputMode="tel" placeholder="09123456789" className={`${inp} w-48 text-left`} />
        </label>
        <button type="submit" name="intent" value="test" disabled={pending} className="btn btn-outline !h-11">ارسال آزمایشی</button>
        <div className="flex-1" />
        <button type="submit" name="intent" value="send" disabled={pending} className="btn !h-11">{pending ? "در حال ثبت…" : sendLabel}</button>
      </div>
      <FormMessage state={state} admin />
    </form>
  );
}

/** تازه‌سازی خودکار صفحه تا وقتی ارسال گروهی در حال اجراست */
export function AutoRefresh({ active, every = 4000 }: { active: boolean; every?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [active, every, router]);
  return active ? <p className="text-xs text-amber-700">ارسال در حال انجام است؛ صفحه به‌صورت خودکار به‌روز می‌شود…</p> : null;
}

/** دکمه‌ی تازه‌سازی لیست قالب‌ها (داخل <form>)؛ هنگام دریافت از sms.ir آیکن می‌چرخد */
export function RefreshButton({ label = "تازه‌سازی لیست" }: { label?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-9 items-center gap-2 border border-bone bg-white px-4 text-xs text-ink transition-colors hover:border-ink hover:bg-linen disabled:cursor-wait disabled:opacity-70"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={pending ? "animate-spin" : ""}>
        <path d="M20 12a8 8 0 1 1-2.6-5.9" />
        <path d="M20 4v5h-5" />
      </svg>
      {pending ? "در حال دریافت…" : label}
    </button>
  );
}
