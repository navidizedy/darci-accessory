"use client";

import type { ReactNode } from "react";
import { useToast, type ConfirmOptions } from "./Toaster";

type Props = Pick<ConfirmOptions, "title" | "confirmLabel" | "tone"> & {
  children: ReactNode;
  /** متن توضیح داخل Toast تأیید */
  message?: ReactNode;
  className?: string;
};

/** دکمه‌ی ارسال فرم که قبل از اجرا با یک Toast از کاربر تأیید می‌گیرد (جایگزین window.confirm). */
export function ConfirmButton({ children, message, title, confirmLabel, tone = "default", className = "" }: Props) {
  const toast = useToast();
  return (
    <button
      type="submit"
      className={className}
      onClick={async (e) => {
        e.preventDefault();
        const btn = e.currentTarget;
        if (await toast.confirm({ title, message, confirmLabel, tone })) btn.form?.requestSubmit(btn);
      }}
    >
      {children}
    </button>
  );
}
