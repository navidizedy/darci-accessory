"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import type { ActionState } from "@/lib/validation";

type Fn = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/**
 * اتصال فرم به اکشن سرور بدون پاک شدن ورودی‌ها هنگام خطا.
 * (در React 19 با `action={...}` فرم بعد از هر ارسال ریست می‌شود؛ اینجا فقط
 * در صورت موفقیت و در صورت درخواست ریست می‌شود.)
 */
export function useFormAction(fn: Fn, opts: { resetOnSuccess?: boolean } = {}) {
  const [state, dispatch, pending] = useActionState(fn, null);
  const [, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(() => dispatch(fd));
  };

  useEffect(() => {
    if (opts.resetOnSuccess && state?.ok) ref.current?.reset();
  }, [state, opts.resetOnSuccess]);

  return { state, pending, formProps: { ref, onSubmit, noValidate: true as const } };
}

/** پیام خطای زیر هر فیلد */
export function FieldError({ state, name }: { state: ActionState; name: string }) {
  const msg = state?.errors?.[name];
  if (!msg) return null;
  return (
    <span role="alert" className="mt-1.5 block text-xs leading-5 text-red-600">
      {msg}
    </span>
  );
}

/** مقدار پیش‌فرض: اگر فرم خطا داشته مقدار ارسالی قبلی، وگرنه مقدار اولیه */
export function keep(state: ActionState, name: string, initial = ""): string {
  return state?.values?.[name] ?? initial;
}

/** پیام کلی فرم (موفقیت یا خطا) */
export function FormMessage({ state, admin = false }: { state: ActionState; admin?: boolean }) {
  if (!state) return null;
  if (!state.ok && state.errors && Object.keys(state.errors).length > 0) {
    // خطاها زیر فیلدها نمایش داده می‌شود؛ فقط یک جمع‌بندی کوتاه
    return (
      <p role="alert" className="text-sm text-red-600">
        لطفاً موارد مشخص‌شده را اصلاح کنید.
      </p>
    );
  }
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`text-sm ${state.ok ? (admin ? "text-emerald-700" : "text-green-700") : "text-red-600"}`}
    >
      {state.message}
    </p>
  );
}

export const invalidCls = (state: ActionState, name: string) =>
  state?.errors?.[name] ? "!border-red-400" : "";
