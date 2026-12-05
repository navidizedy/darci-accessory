"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { passwordLogin, requestOtp, verifyOtp, type OtpState } from "@/app/actions/auth";
import { FieldError, FormMessage, useFormAction } from "./FormKit";
import { toFa } from "@/lib/format";
import { PasswordInput } from "./PasswordInput";

export function LoginClient({ next, initialMode }: { next: string; initialMode: "otp" | "password" }) {
  const [mode, setMode] = useState(initialMode);
  return (
    <div className="v-authbox">
      <div className="lg">{process.env.NEXT_PUBLIC_SHOP_NAME ?? "دارکی اکسسوری"}</div>
      {mode === "otp" ? <OtpFlow next={next} /> : <PasswordForm next={next} />}
      <p className="alt">
        {mode === "otp" ? (
          <>حساب با رمز عبور دارید؟ <a href="#" onClick={(e) => { e.preventDefault(); setMode("password"); }}>ورود با رمز</a></>
        ) : (
          <>ترجیح می‌دهید با پیامک وارد شوید؟ <a href="#" onClick={(e) => { e.preventDefault(); setMode("otp"); }}>ورود با کد یکبارمصرف</a></>
        )}
      </p>
      <p className="alt" style={{ fontSize: 12 }}>ورود شما امن است و شمارهٔ موبایلتان نزد ما محفوظ می‌ماند.</p>
      <p className="alt"><Link href="/">بازگشت به فروشگاه</Link></p>
    </div>
  );
}

function OtpFlow({ next }: { next: string }) {
  const [reqState, reqAction, reqPending] = useActionState<OtpState, FormData>(requestOtp, null);
  const [verState, verAction, verPending] = useActionState<OtpState, FormData>(verifyOtp, null);
  const [, start] = useTransition();
  const [left, setLeft] = useState(0);
  // «ویرایش شماره»: کاربر از مرحله‌ی کد به مرحله‌ی شماره برمی‌گردد
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    if (!reqState) return;
    /* eslint-disable react-hooks/set-state-in-effect */
    if (reqState.ok) {
      setPhone(reqState.phone ?? "");
      setStep("code");
      setLeft(reqState.retryIn ?? 60);
    } else {
      setStep("phone");
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [reqState]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (verState && verState.step === "phone") setStep("phone");
  }, [verState]);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  if (step === "code") {
    // خطای مربوط به کد، فقط برای همین شماره نمایش داده می‌شود (نه برای شماره‌ی قبلی)
    const err = verState && !verState.ok && verState.phone === phone ? verState.message : "";
    return (
      <form action={(fd) => start(() => verAction(fd))} noValidate>
        <h1>کد تأیید را وارد کنید</h1>
        <p className="sub">
          کد ۵ رقمی برای شمارهٔ <b dir="ltr">{toFa(phone)}</b> ارسال شد.{" "}
          <a href="#" onClick={(e) => { e.preventDefault(); setStep("phone"); }}>ویرایش شماره</a>
        </p>
        <input type="hidden" name="phone" value={phone} />
        <input type="hidden" name="next" value={next} />
        <label className="v-field">
          <input className="v-in v-otp" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={5} autoFocus placeholder="•••••" aria-label="کد تأیید" />
        </label>
        {err && <p className="v-msg bad" role="alert">{err}</p>}
        {!err && reqState?.ok && reqState.phone === phone && reqState.message && <p className="v-msg" role="status">{reqState.message}</p>}
        <button className="v-btn block" disabled={verPending}>{verPending ? "در حال بررسی…" : "تأیید و ورود"}</button>
        <p className="alt">
          {left > 0 ? `ارسال مجدد کد تا ${toFa(left)} ثانیه دیگر` : (
            <a href="#" onClick={(e) => { e.preventDefault(); if (reqPending) return; const fd = new FormData(); fd.set("phone", phone); start(() => reqAction(fd)); }}>ارسال مجدد کد</a>
          )}
        </p>
      </form>
    );
  }
  const err = reqState && !reqState.ok ? reqState.message : verState && !verState.ok && verState.step === "phone" ? verState.message : "";
  return (
    <form action={reqAction} noValidate>
      <h1>ورود یا ثبت‌نام</h1>
      <p className="sub">شمارهٔ موبایل خود را وارد کنید تا کد ورود برایتان بفرستیم.</p>
      <label className="v-field">
        <span className="l">شمارهٔ موبایل</span>
        <input className="v-in v-ltr" name="phone" inputMode="tel" autoComplete="tel" maxLength={14} placeholder="09123456789" defaultValue={phone} autoFocus />
        {reqState?.errors?.phone && <span className="v-err" role="alert">{reqState.errors.phone}</span>}
      </label>
      {err && !reqState?.errors && <p className="v-msg bad" role="alert">{err}</p>}
      <button className="v-btn block" disabled={reqPending}>{reqPending ? "در حال ارسال…" : "دریافت کد ورود"}</button>
    </form>
  );
}

function PasswordForm({ next }: { next: string }) {
  const { state, pending, formProps } = useFormAction(passwordLogin);
  return (
    <form {...formProps}>
      <h1>ورود با رمز عبور</h1>
      <p className="sub">نام کاربری یا شمارهٔ موبایل خود را وارد کنید.</p>
      <input type="hidden" name="next" value={next} />
      <label className="v-field"><span className="l">نام کاربری یا موبایل</span>
        <input className="v-in v-ltr" name="identifier" autoComplete="username" maxLength={60} defaultValue={state?.values?.identifier ?? ""} /><FieldError state={state} name="identifier" /></label>
      <label className="v-field"><span className="l">رمز عبور</span>
        <PasswordInput className="v-in v-ltr" name="password" autoComplete="current-password" maxLength={128} /><FieldError state={state} name="password" /></label>
      {state && !state.ok && !state.errors && <FormMessage state={state} />}
      <button className="v-btn block" disabled={pending}>{pending ? "در حال ورود…" : "ورود"}</button>
    </form>
  );
}
