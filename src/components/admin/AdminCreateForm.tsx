"use client";

import { createAdmin } from "@/app/actions/admins";
import { PasswordInput } from "../PasswordInput";
import { FieldError, FormMessage, invalidCls, useFormAction } from "../FormKit";

const inp = "h-11 w-full border border-bone bg-white px-3 text-sm outline-none focus:border-ink";
const Lbl = ({ children }: { children: React.ReactNode }) => <span className="mb-1.5 block text-xs text-ash">{children}</span>;

/** فرم ساخت مدیر جدید (فقط در صفحه‌ی مخصوص مالک نمایش داده می‌شود؛ مجوز واقعی در اکشن سرور بررسی می‌شود) */
export function AdminCreateForm() {
  const { state, pending, formProps } = useFormAction(createAdmin, { resetOnSuccess: true });
  return (
    <form {...formProps} className="grid gap-4 p-5 md:grid-cols-2" autoComplete="off">
      <label><Lbl>نام و نام خانوادگی *</Lbl>
        <input name="name" maxLength={60} defaultValue={state?.values?.name} className={`${inp} ${invalidCls(state, "name")}`} />
        <FieldError state={state} name="name" /></label>
      <label><Lbl>شماره موبایل * (ورود با کد پیامکی)</Lbl>
        <input name="phone" dir="ltr" inputMode="numeric" maxLength={14} placeholder="09123456789" defaultValue={state?.values?.phone} className={`${inp} ${invalidCls(state, "phone")}`} />
        <FieldError state={state} name="phone" /></label>
      <label><Lbl>نام کاربری (اختیاری؛ برای ورود با رمز)</Lbl>
        <input name="username" dir="ltr" maxLength={30} defaultValue={state?.values?.username} className={`${inp} ${invalidCls(state, "username")}`} />
        <FieldError state={state} name="username" /></label>
      <label><Lbl>رمز عبور (اختیاری؛ حداقل ۸ کاراکتر، حروف و عدد)</Lbl>
        <PasswordInput side="right" name="password" dir="ltr" maxLength={64} autoComplete="new-password" className={`${inp} ${invalidCls(state, "password")}`} />
        <FieldError state={state} name="password" /></label>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="promote" /> ارتقای کاربر موجود (اگر این شماره قبلاً مشتری بوده، همان حساب مدیر می‌شود)</label>
      </div>
      <div className="flex items-center gap-4 md:col-span-2">
        <button disabled={pending} className="btn btn-sm">{pending ? "…" : "ساخت مدیر"}</button>
        <FormMessage state={state} admin />
      </div>
    </form>
  );
}
