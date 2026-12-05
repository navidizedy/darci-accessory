"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { updateProfile } from "@/app/actions/auth";
import { LogoutForm } from "./LogoutForm";
import { saveAddress } from "@/app/actions/panel";
import type { Address } from "@/db/schema";
import { PROVINCES, toFa } from "@/lib/format";
import { toJalali } from "@/lib/jalali";
import { tehranParts } from "@/lib/tz";
import { FieldError, FormMessage, useFormAction } from "./FormKit";
import { useToast } from "./Toaster";

const sv = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const PIcons = {
  dash: <svg {...sv}><rect x="4" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" /></svg>,
  orders: <svg {...sv}><path d="M5.5 8h13l-1 11.2a1.8 1.8 0 0 1-1.8 1.6H8.3a1.8 1.8 0 0 1-1.8-1.6L5.5 8Z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg>,
  track: <svg {...sv}><path d="M21 3 10.5 13.5" /><path d="M21 3l-6.5 18-4-7.5L3 9.5 21 3Z" /></svg>,
  club: <svg {...sv}><circle cx="12" cy="9" r="5" /><path d="m8.8 13.4-1.6 7 4.8-2.6 4.8 2.6-1.6-7" /></svg>,
  pin: <svg {...sv}><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>,
  heart: <svg {...sv}><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" /></svg>,
  ticket: <svg {...sv}><rect x="3.5" y="6" width="17" height="12" rx="3" /><path d="M8 11h8M8 14h4.5" /></svg>,
  user: <svg {...sv}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></svg>,
  out: <svg {...sv}><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M16 8l4 4-4 4M20 12H9" /></svg>,
};

const NAV: { href: string; label: string; icon: ReactNode; exact?: boolean }[] = [
  { href: "/panel", label: "پیشخوان", icon: PIcons.dash, exact: true },
  { href: "/panel/orders", label: "سفارش‌های من", icon: PIcons.orders },
  { href: "/panel/track", label: "پیگیری سفارش", icon: PIcons.track },
  { href: "/panel/club", label: "کلاب مشتریان", icon: PIcons.club },
  { href: "/panel/addresses", label: "آدرس‌ها", icon: PIcons.pin },
  { href: "/panel/wishlist", label: "علاقه‌مندی‌ها", icon: PIcons.heart },
  { href: "/panel/tickets", label: "تیکت پشتیبانی", icon: PIcons.ticket },
  { href: "/panel/profile", label: "پروفایل", icon: PIcons.user },
];

export function Avatar({ src, size = 72 }: { src?: string; size?: number }) {
  return (
    <span className="v-av" style={{ width: size, height: size }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" />
      ) : (
        <svg width={size * 0.44} height={size * 0.44} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></svg>
      )}
    </span>
  );
}

export function PanelNav({ name, phone, avatar }: { name: string; phone: string; avatar: string }) {
  const path = usePathname();
  return (
    <aside className="v-pnav">
      <div className="u">
        <Avatar src={avatar} />
        <b>{name}</b>
        <small dir="ltr">{phone}</small>
      </div>
      <nav className="links" aria-label="منوی حساب کاربری">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={(n.exact ? path === n.href : path.startsWith(n.href)) ? "on" : ""}>
            {n.icon}
            <span>{n.label}</span>
          </Link>
        ))}
        <LogoutForm>
          <button type="submit" className="out">{PIcons.out}<span>خروج</span></button>
        </LogoutForm>
      </nav>
    </aside>
  );
}

export function AddressForm({ address }: { address?: Address }) {
  const { state, pending, formProps } = useFormAction(saveAddress, { resetOnSuccess: !address });
  const v = (k: keyof Address, d = "") => state?.values?.[k] ?? (address ? String(address[k] ?? d) : d);
  return (
    <form {...formProps} className={address ? "" : "v-pbox-form"} style={{ marginBottom: 6 }}>
      {address && <input type="hidden" name="id" value={address.id} />}
      <div className="v-grid2">
        <label className="v-field"><span className="l">عنوان آدرس</span><input name="title" className="v-in" maxLength={30} defaultValue={v("title", address ? "" : "خانه")} /></label>
        <label className="v-field"><span className="l">نام گیرنده</span><input name="receiver" className="v-in" maxLength={60} defaultValue={v("receiver")} /><FieldError state={state} name="receiver" /></label>
        <label className="v-field"><span className="l">موبایل گیرنده</span><input name="phone" className="v-in v-ltr" inputMode="tel" maxLength={14} defaultValue={v("phone")} /><FieldError state={state} name="phone" /></label>
        <label className="v-field"><span className="l">کد پستی</span><input name="postalCode" className="v-in v-ltr" inputMode="numeric" maxLength={10} defaultValue={v("postalCode")} /><FieldError state={state} name="postalCode" /></label>
        <label className="v-field"><span className="l">استان</span>
          <select name="province" className="v-in" defaultValue={v("province")}><option value="">انتخاب کنید</option>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select><FieldError state={state} name="province" /></label>
        <label className="v-field"><span className="l">شهر</span><input name="city" className="v-in" maxLength={40} defaultValue={v("city")} /><FieldError state={state} name="city" /></label>
      </div>
      <label className="v-field"><span className="l">نشانی کامل</span><textarea name="address" className="v-in" rows={3} maxLength={400} defaultValue={v("address")} /><FieldError state={state} name="address" /></label>
      <label className="v-check"><input type="checkbox" name="isDefault" defaultChecked={address?.isDefault} /> <span>نشانی پیش‌فرض</span></label>
      <button className="v-btn" disabled={pending}>{pending ? "…" : address ? "ذخیره تغییرات" : "افزودن آدرس"}</button>
      <FormMessage state={state} />
    </form>
  );
}

const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

type ProfileUser = {
  name: string;
  email: string | null;
  username: string | null;
  phone: string;
  hasPassword: boolean;
  nationalCode: string | null;
  birthDate: string | null;
  avatar: string;
  smsOptOut: boolean;
};

export function ProfileForm({ user }: { user: ProfileUser }) {
  const router = useRouter();
  const { state, pending, formProps } = useFormAction(updateProfile);
  const v = (k: string, d: string) => state?.values?.[k] ?? d;
  const [by0, bm0, bd0] = (user.birthDate ?? "").split("/").map((x) => (x ? String(Number(x)) : ""));
  const nowY = (() => { const n = tehranParts(new Date()); return toJalali(n.y, n.m, n.d).jy; })();
  const years = Array.from({ length: nowY - 1300 + 1 }, (_, i) => nowY - i);

  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [avatar, setAvatar] = useState(user.avatar);
  const [busy, setBusy] = useState(false);
  const [avErr, setAvErr] = useState("");
  const [fileName, setFileName] = useState("");
  const [uploaded, setUploaded] = useState(false);

  const upload = async (file?: File) => {
    if (!file) return;
    setAvErr("");
    setFileName(file.name);
    setUploaded(false);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setAvErr("فقط تصاویر jpg، png یا webp مجاز است.");
    if (file.size > 2 * 1024 * 1024) return setAvErr("حجم عکس حداکثر ۲ مگابایت باشد.");
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const r = await fetch("/api/panel/avatar", { method: "POST", body: fd });
      const d = await r.json();
      if (r.ok) { setAvatar(d.url); setUploaded(true); router.refresh(); } else setAvErr(d.error ?? "خطا در آپلود عکس.");
    } catch {
      setAvErr("خطا در ارتباط با سرور.");
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  };
  const removeAvatar = async () => {
    const ok = await toast.confirm({ title: "حذف عکس پروفایل؟", message: "عکس فعلی شما حذف می‌شود.", confirmLabel: "بله، حذف شود", tone: "danger" });
    if (!ok) return;
    setBusy(true);
    await fetch("/api/panel/avatar", { method: "DELETE" });
    setAvatar("");
    setFileName("");
    setUploaded(false);
    setBusy(false);
    router.refresh();
    toast.success("عکس پروفایل حذف شد.");
  };

  return (
    <form {...formProps} className="v-box v-pform">
      <h1 className="v-ptitle">پروفایل من</h1>

      <div className="v-avrow">
        <Avatar src={avatar} size={82} />
        <div className="grow">
          <span className="l">عکس پروفایل</span>
          <div className="v-fpick">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => upload(e.target.files?.[0])} disabled={busy} />
            <button type="button" className="v-btn ghost sm" onClick={() => fileRef.current?.click()} disabled={busy}>انتخاب عکس</button>
            <span className="v-fname" dir="ltr" title={fileName}>{busy ? "در حال آپلود…" : fileName ? `${fileName}${uploaded ? " ✓" : ""}` : "فایلی انتخاب نشده"}</span>
          </div>
          <small className="hint">jpg, png یا webp تا ۲ مگابایت {avatar && <button type="button" className="v-lnk" onClick={removeAvatar} disabled={busy}>حذف عکس</button>}</small>
          {avErr && <span role="alert" className="mt-1.5 block text-xs leading-5 text-red-600">{avErr}</span>}
        </div>
      </div>

      <div className="v-grid2">
        <label className="v-field"><span className="l">نام و نام خانوادگی</span><input name="name" className="v-in" maxLength={60} defaultValue={v("name", user.name === "کاربر" ? "" : user.name)} /><FieldError state={state} name="name" /></label>
        <label className="v-field"><span className="l">نام کاربری</span><input name="username" className="v-in v-ltr" maxLength={30} defaultValue={v("username", user.username ?? "")} /><FieldError state={state} name="username" /></label>
        <label className="v-field"><span className="l">ایمیل</span><input name="email" className="v-in v-ltr" maxLength={120} defaultValue={v("email", user.email ?? "")} /><FieldError state={state} name="email" /></label>
        <label className="v-field"><span className="l">کد ملی</span><input name="nationalCode" className="v-in v-ltr" inputMode="numeric" maxLength={10} defaultValue={v("nationalCode", user.nationalCode ?? "")} /><FieldError state={state} name="nationalCode" /></label>
      </div>

      <div className="v-field">
        <span className="l">تاریخ تولد</span>
        <div className="v-dob">
          <select name="birthD" className="v-in" defaultValue={v("birthD", bd0)} aria-label="روز"><option value="">روز</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{toFa(i + 1)}</option>)}</select>
          <select name="birthM" className="v-in" defaultValue={v("birthM", bm0)} aria-label="ماه"><option value="">ماه</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
          <select name="birthY" className="v-in" defaultValue={v("birthY", by0)} aria-label="سال"><option value="">سال</option>{years.map((y) => <option key={y} value={y}>{toFa(y)}</option>)}</select>
        </div>
        <FieldError state={state} name="birthDate" />
        <small className="hint">اگر تاریخ تولدتان را وارد کنید، روز تولد هدیه‌ای برایتان می‌فرستیم.</small>
      </div>

      <label className="v-field"><span className="l">موبایل</span><input className="v-in v-ltr" value={user.phone} disabled readOnly style={{ background: "var(--c-soft)" }} /><small className="hint">تغییر شماره موبایل از طریق پشتیبانی انجام می‌شود.</small></label>

      <label className="v-field"><span className="l">{user.hasPassword ? "رمز عبور جدید" : "تعیین رمز عبور"}</span><input name="password" type="password" autoComplete="new-password" className="v-in v-ltr" maxLength={128} /><FieldError state={state} name="password" /><small className="hint">اگر نمی‌خواهید رمز عوض شود، خالی بگذارید.</small></label>

      <label className="v-field" style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
        <input type="checkbox" name="smsOptOut" defaultChecked={user.smsOptOut} style={{ marginTop: 5, width: 16, height: 16, flexShrink: 0 }} />
        <span>
          <span className="l" style={{ display: "block", marginBottom: 2 }}>پیامک تبلیغاتی و اطلاع‌رسانی جشنواره‌ها برایم فرستاده نشود</span>
          <small className="hint">پیامک‌های ضروری مثل کد ورود و وضعیت سفارش همچنان ارسال می‌شود.</small>
        </span>
      </label>

      <div><button className="v-btn" disabled={pending}>{pending ? "…" : "ذخیره تغییرات"}</button></div>
      <FormMessage state={state} />
    </form>
  );
}
