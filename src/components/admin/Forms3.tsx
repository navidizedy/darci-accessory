"use client";

import { useState } from "react";
import { adjustStock } from "@/app/actions/admin3";
import { FieldError, FormMessage, invalidCls, useFormAction } from "../FormKit";

const inp = "h-11 w-full border border-bone bg-white px-3 text-sm outline-none focus:border-ink";
const Lbl = ({ children }: { children: React.ReactNode }) => <span className="mb-1.5 block text-xs text-ash">{children}</span>;

/* ---------------- تغییر موجودی ---------------- */
export const ADJUST_OPTIONS = [
  { value: "receive", label: "ورود کالا (خرید / تأمین)" },
  { value: "return", label: "مرجوعی از مشتری" },
  { value: "damaged", label: "ضایعات / آسیب‌دیده (کاهش)" },
  { value: "adjust", label: "انبارگردانی (تنظیم روی عدد شمارش‌شده)" },
];

export function StockAdjustForm({ productId, compact = false }: { productId: number; compact?: boolean }) {
  const { state, pending, formProps } = useFormAction(adjustStock, { resetOnSuccess: true });
  const [type, setType] = useState("receive");
  return (
    <form {...formProps} className={compact ? "space-y-1" : "space-y-4"}>
      <input type="hidden" name="id" value={productId} />
      <div className={compact ? "flex items-center gap-1" : "grid gap-4 sm:grid-cols-2"}>
        <label className="block">
          {!compact && <Lbl>نوع تغییر</Lbl>}
          <select
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            aria-label="نوع تغییر موجودی"
            className={compact ? "h-8 border border-bone bg-white px-1 text-xs outline-none focus:border-ink" : inp}
          >
            {ADJUST_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{compact ? o.label.split(" (")[0] : o.label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          {!compact && <Lbl>{type === "adjust" ? "موجودی شمارش‌شده" : "تعداد"}</Lbl>}
          <input
            name="qty"
            inputMode="numeric"
            maxLength={8}
            placeholder={type === "adjust" ? "موجودی" : "تعداد"}
            aria-label="تعداد"
            className={compact ? `h-8 w-16 border border-bone bg-white text-center text-sm outline-none focus:border-ink ${state?.errors?.qty ? "!border-red-400" : ""}` : `${inp} ${invalidCls(state, "qty")}`}
          />
          {!compact && <FieldError state={state} name="qty" />}
        </label>
        {compact && <button disabled={pending} className="h-8 bg-ink px-3 text-xs text-paper disabled:opacity-60">{pending ? "…" : "ثبت"}</button>}
      </div>
      {!compact && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><Lbl>شماره فاکتور / مرجع (اختیاری)</Lbl><input name="ref" maxLength={60} dir="ltr" className={`${inp} ${invalidCls(state, "ref")}`} /></label>
            <label className="block"><Lbl>توضیحات (اختیاری)</Lbl><input name="note" maxLength={200} className={inp} /></label>
          </div>
          <div className="flex items-center gap-4">
            <button disabled={pending} className="btn btn-sm">{pending ? "در حال ثبت…" : "ثبت تغییر موجودی"}</button>
            <FormMessage state={state} admin />
          </div>
        </>
      )}
      {compact && state && <p className={`text-[0.7rem] ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
    </form>
  );
}
