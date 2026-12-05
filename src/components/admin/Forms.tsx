"use client";

import { useEffect, useState } from "react";
import {
  saveCategory,
  saveCoupon,
  saveMaterial,
  saveSettings,
  updateOrder,
} from "@/app/actions/admin";
import type { Category, Coupon, Material, Order } from "@/db/schema";
import type { ShopSettings } from "@/lib/queries";
import { SETTINGS_FIELDS } from "@/lib/settings-fields";
import { ORDER_STATUSES, PAYMENT_STATUSES, PAYMENT_TONES, formatDateTime } from "@/lib/format";
import { FieldError, FormMessage, invalidCls, useFormAction } from "../FormKit";
import { JalaliDateInput } from "../JalaliDateInput";
import { IconUpload } from "../Icons";
import { tehranIsoDay } from "@/lib/tz";

const inp = "h-11 w-full border border-bone bg-white px-3 text-sm outline-none focus:border-ink";
const area = "w-full border border-bone bg-white p-3 text-sm leading-7 outline-none focus:border-ink";
const Lbl = ({ children }: { children: React.ReactNode }) => <span className="mb-1.5 block text-xs text-ash">{children}</span>;

const dayVal = (d: Date | null | undefined) => (d ? tehranIsoDay(d) : "");

export function CouponForm({ coupon }: { coupon?: Coupon }) {
  const { state, pending, formProps } = useFormAction(saveCoupon, { resetOnSuccess: !coupon });
  const [type, setType] = useState(coupon?.type ?? "percent");
  const err = (k: string) => `${inp} ${invalidCls(state, k)}`;
  return (
    <form {...formProps} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
      {coupon && <input type="hidden" name="id" value={coupon.id} />}
      <label><Lbl>کد تخفیف *</Lbl><input name="code" dir="ltr" maxLength={30} defaultValue={coupon?.code} placeholder="SUMMER20" className={err("code")} /><FieldError state={state} name="code" /></label>
      <label className="sm:col-span-1 lg:col-span-2"><Lbl>توضیح داخلی (برای مدیر؛ به مشتری نمایش داده نمی‌شود)</Lbl><input name="description" maxLength={120} defaultValue={coupon?.description} placeholder="مثلاً: جشنواره‌ی شب یلدا" className={err("description")} /><FieldError state={state} name="description" /></label>
      <label><Lbl>نوع تخفیف</Lbl>
        <select name="type" value={type} onChange={(e) => setType(e.target.value)} className={inp}><option value="percent">درصدی</option><option value="fixed">مبلغ ثابت (تومان)</option></select>
      </label>
      <label><Lbl>{type === "percent" ? "درصد تخفیف (۱ تا ۱۰۰) *" : "مبلغ تخفیف (تومان) *"}</Lbl><input name="value" inputMode="numeric" maxLength={12} defaultValue={coupon?.value} className={err("value")} /><FieldError state={state} name="value" /></label>
      {type === "percent" ? (
        <label><Lbl>سقف مبلغ تخفیف (تومان)</Lbl><input name="maxDiscount" inputMode="numeric" maxLength={12} defaultValue={coupon?.maxDiscount ?? ""} placeholder="بدون سقف" className={err("maxDiscount")} /><FieldError state={state} name="maxDiscount" /></label>
      ) : <div className="hidden sm:block" />}
      <label><Lbl>حداقل مبلغ کالاهای مشمول (تومان)</Lbl><input name="minOrder" inputMode="numeric" maxLength={12} defaultValue={coupon?.minOrder ?? 0} className={err("minOrder")} /><FieldError state={state} name="minOrder" /></label>
      <label><Lbl>سقف کل دفعات استفاده</Lbl><input name="maxUses" inputMode="numeric" maxLength={8} defaultValue={coupon?.maxUses ?? ""} placeholder="نامحدود" className={err("maxUses")} /><FieldError state={state} name="maxUses" /></label>
      <label><Lbl>سقف استفاده‌ی هر کاربر</Lbl><input name="perUserLimit" inputMode="numeric" maxLength={3} defaultValue={coupon?.perUserLimit ?? 1} className={err("perUserLimit")} /><FieldError state={state} name="perUserLimit" /></label>
      <label><Lbl>تاریخ شروع</Lbl><JalaliDateInput name="startsAt" defaultValue={dayVal(coupon?.startsAt)} className={err("startsAt")} /><FieldError state={state} name="startsAt" /></label>
      <label><Lbl>تاریخ انقضا</Lbl><JalaliDateInput name="expiresAt" defaultValue={dayVal(coupon?.expiresAt)} className={err("expiresAt")} /><FieldError state={state} name="expiresAt" /></label>
      <div className="space-y-3 sm:col-span-2 lg:col-span-3">
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="excludeDiscounted" defaultChecked={coupon?.excludeDiscounted ?? true} className="mt-1 h-4 w-4" /><span>اعمال نشدن روی کالاهای دارای تخفیف<span className="block text-xs text-mist">فقط کالاهایی که قیمت حراج ندارند مشمول این کد می‌شوند (پیشنهاد می‌شود فعال بماند).</span></span></label>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="firstOrderOnly" defaultChecked={coupon?.firstOrderOnly ?? false} className="mt-1 h-4 w-4" /><span>فقط برای اولین خرید کاربر<span className="block text-xs text-mist">کاربری که قبلاً سفارش ثبت کرده نمی‌تواند از این کد استفاده کند.</span></span></label>
      </div>
      <p className="text-xs leading-6 text-mist sm:col-span-2 lg:col-span-3">
        هر کاربر طبق «سقف استفاده‌ی هر کاربر» از هر کد استفاده می‌کند (پیش‌فرض ۱ بار). اگر پرداخت سفارش ناموفق باشد یا مهلت پرداخت تمام شود، استفاده از کد آزاد می‌شود.
        حداقل مبلغ سفارش روی مجموع کالاهای مشمول سنجیده می‌شود و تخفیف کلاب مشتریان جدا از کد تخفیف اعمال می‌شود.
      </p>
      <div className="flex items-center gap-4 sm:col-span-2 lg:col-span-3">
        <button disabled={pending} className="btn btn-sm">{pending ? "…" : coupon ? "ذخیره تغییرات" : "ساخت کد تخفیف"}</button>
        <FormMessage state={state} admin />
      </div>
    </form>
  );
}

export function CategoryForm({ category }: { category?: Category }) {
  const { state, pending, formProps } = useFormAction(saveCategory, { resetOnSuccess: !category });
  const [image, setImage] = useState(category?.image ?? "");
  const [busy, setBusy] = useState(false);
  const [uploadErr, setUploadErr] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!category && state?.ok) setImage("");
  }, [state, category]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setUploadErr("");
    const fd = new FormData();
    fd.append("files", files[0]);
    try {
      const r = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const d = await r.json();
      if (r.ok) setImage(d.urls[0]);
      else setUploadErr(d.error ?? "خطا در آپلود تصویر.");
    } catch {
      setUploadErr("خطا در ارتباط با سرور.");
    }
    setBusy(false);
  };

  return (
    <form {...formProps} className="grid gap-4 p-5 md:grid-cols-2">
      {category && <input type="hidden" name="id" value={category.id} />}
      <label><Lbl>نام دسته‌بندی *</Lbl><input name="name" defaultValue={category?.name} maxLength={60} className={`${inp} ${invalidCls(state, "name")}`} /><FieldError state={state} name="name" /></label>
      <label><Lbl>نامک</Lbl><input name="slug" dir="ltr" defaultValue={category?.slug} maxLength={80} placeholder="خودکار" className={`${inp} ${invalidCls(state, "slug")}`} /><FieldError state={state} name="slug" /></label>
      <label><Lbl>ترتیب نمایش</Lbl><input name="sortOrder" inputMode="numeric" maxLength={6} defaultValue={category?.sortOrder ?? 0} className={`${inp} ${invalidCls(state, "sortOrder")}`} /><FieldError state={state} name="sortOrder" /></label>
      <div>
        <Lbl>تصویر</Lbl>
        <div className="flex gap-2">
          <input name="image" value={image} onChange={(e) => setImage(e.target.value)} dir="ltr" maxLength={500} placeholder="/uploads/… یا https://…" className={`${inp} ${invalidCls(state, "image")}`} />
          <label className="btn btn-outline btn-sm !h-11 cursor-pointer">
            <IconUpload width={16} height={16} />{busy ? "…" : "آپلود"}
            <input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files)} />
          </label>
        </div>
        <FieldError state={state} name="image" />
        {uploadErr && <span role="alert" className="mt-1.5 block text-xs text-red-600">{uploadErr}</span>}
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="showOnHome" defaultChecked={category?.showOnHome} /> نمایش یک ردیف محصولات این دسته در صفحه اصلی</label>
      <label><Lbl>عنوان ردیف در صفحه اصلی</Lbl><input name="homeTitle" defaultValue={category?.homeTitle} maxLength={80} placeholder="مثلاً: ساعت و اکسسوری زنانه" className={inp} /></label>
      <div className="flex items-center gap-4 md:col-span-2">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="h-14 w-14 bg-linen object-cover" />
        )}
        <button disabled={pending || busy} className="btn btn-sm">{pending ? "…" : category ? "ذخیره" : "افزودن دسته‌بندی"}</button>
        <FormMessage state={state} admin />
      </div>
    </form>
  );
}

/** مدیریت گزینه‌های فیلتر «جنس» فروشگاه */
export function MaterialForm({ material }: { material?: Material }) {
  const { state, pending, formProps } = useFormAction(saveMaterial, { resetOnSuccess: !material });
  return (
    <form {...formProps} className="flex flex-wrap items-start gap-3">
      {material && <input type="hidden" name="id" value={material.id} />}
      <label className="min-w-[180px] flex-1">
        <span className="sr-only">عنوان جنس</span>
        <input name="name" defaultValue={material?.name} maxLength={60} placeholder="عنوان جنس، مثلاً چرم طبیعی" className={`${inp} ${invalidCls(state, "name")}`} />
        <FieldError state={state} name="name" />
      </label>
      <label className="w-28">
        <span className="sr-only">ترتیب نمایش</span>
        <input name="sortOrder" inputMode="numeric" maxLength={6} defaultValue={material?.sortOrder ?? 0} placeholder="ترتیب" title="ترتیب نمایش" className={`${inp} ${invalidCls(state, "sortOrder")}`} />
        <FieldError state={state} name="sortOrder" />
      </label>
      <button disabled={pending} className="btn btn-sm !h-11">{pending ? "…" : material ? "ذخیره" : "افزودن"}</button>
      {state?.ok && <span className="self-center text-sm text-emerald-700">{state.message}</span>}
    </form>
  );
}

function LogoUpload({ name, label, initial, error }: { name: string; label: string; initial: string; error?: string }) {
  const [url, setUrl] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setErr("");
    const fd = new FormData();
    fd.append("files", files[0]);
    try {
      const r = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const d = await r.json();
      if (r.ok) setUrl(d.urls[0]); else setErr(d.error ?? "خطا در آپلود تصویر.");
    } catch { setErr("خطا در ارتباط با سرور."); }
    setBusy(false);
  };
  return (
    <div>
      <Lbl>{label}</Lbl>
      <input type="hidden" name={name} value={url} />
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-20 w-44 items-center justify-center border border-dashed border-bone bg-linen p-2">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="لوگوی فروشگاه" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-xs text-ash">لوگویی انتخاب نشده</span>
          )}
        </div>
        <label className="btn btn-outline btn-sm !h-11 cursor-pointer">
          <IconUpload width={16} height={16} />{busy ? "در حال آپلود…" : url ? "تغییر لوگو" : "آپلود لوگو"}
          <input type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
        </label>
        {url && <button type="button" className="btn btn-outline btn-sm !h-11" onClick={() => setUrl("")}>حذف لوگو</button>}
      </div>
      {(error || err) && <span role="alert" className="mt-1.5 block text-xs text-red-600">{error || err}</span>}
    </div>
  );
}

export function ColorField({ name, label, initial, fallback, error }: { name: string; label: string; initial: string; fallback: string; error?: string }) {
  const [v, setV] = useState(initial || fallback);
  const valid = /^#[0-9a-fA-F]{6}$/.test(v);
  return (
    <div>
      <Lbl>{label}</Lbl>
      <div className="flex items-center gap-3">
        <input type="color" value={valid ? v.toLowerCase() : fallback} onChange={(e) => setV(e.target.value)} aria-label={label} className="h-11 w-14 cursor-pointer border border-bone bg-white p-1" />
        <input name={name} value={v} onChange={(e) => setV(e.target.value.trim())} maxLength={7} dir="ltr" style={{ textAlign: "right" }} className={`${inp} !w-32 ${error ? "!border-red-400" : ""}`} />
        <button type="button" className="btn btn-outline btn-sm !h-11" onClick={() => setV(fallback)}>پیش‌فرض</button>
      </div>
      {error && <span role="alert" className="mt-1.5 block text-xs text-red-600">{error}</span>}
    </div>
  );
}

export function SettingsForm({ values }: { values: ShopSettings }) {
  const { state, pending, formProps } = useFormAction(saveSettings);
  return (
    <form {...formProps} className="grid gap-5 p-5 md:grid-cols-2">
      {SETTINGS_FIELDS.map((f) => f.kind === "image" ? (
        <div key={f.key} className="md:col-span-2">
          <LogoUpload name={f.key} label={f.label} initial={values[f.key]} error={state?.errors?.[f.key]} />
        </div>
      ) : f.kind === "color" ? (
        <ColorField key={f.key} name={f.key} label={f.label} initial={values[f.key]} fallback={f.fallback ?? "#111111"} error={state?.errors?.[f.key]} />
      ) : (
        <label key={f.key} className={f.wide ? "md:col-span-2" : ""}>
          <Lbl>{f.label}{f.required ? " *" : ""}</Lbl>
          {f.area ? (
            <textarea name={f.key} defaultValue={values[f.key]} rows={f.max > 1000 ? 8 : 3} maxLength={f.max} className={`${area} ${invalidCls(state, f.key)}`} />
          ) : (
            <input name={f.key} defaultValue={values[f.key]} maxLength={f.max} dir={f.ltr ? "ltr" : undefined} style={f.ltr ? { textAlign: "right" } : undefined} className={`${inp} ${invalidCls(state, f.key)}`} />
          )}
          <FieldError state={state} name={f.key} />
        </label>
      ))}
      <div className="flex items-center gap-4 md:col-span-2">
        <button disabled={pending} className="btn">{pending ? "در حال ذخیره…" : "ذخیره تنظیمات"}</button>
        <FormMessage state={state} admin />
      </div>
    </form>
  );
}

export function OrderManageForm({ order }: { order: Order }) {
  const { state, pending, formProps } = useFormAction(updateOrder);
  const paid = order.paymentStatus === "paid";
  // مراحل مجاز: بدون پرداخت فقط «در انتظار پرداخت»؛ پس از پرداخت «پردازش ← ارسال ← تحویل»
  const allowed = paid ? ["processing", "shipped", "delivered"] : ["pending"];
  const [status, setStatus] = useState(order.status);

  return (
    <form {...formProps} className="space-y-5 p-5">
      <input type="hidden" name="id" value={order.id} />
      <div className="rounded border border-bone bg-[#fafafa] p-3 text-sm leading-7">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-ash">وضعیت پرداخت (خودکار از درگاه)</span>
          <b className={PAYMENT_TONES[order.paymentStatus] ?? ""}>{PAYMENT_STATUSES[order.paymentStatus] ?? order.paymentStatus}</b>
        </div>
        {order.paidAt && <div className="text-xs text-ash">زمان پرداخت: {formatDateTime(order.paidAt)}</div>}
        {order.paymentRef && <div className="text-xs text-ash">شماره‌ی تراکنش: <bdi dir="ltr">{order.paymentRef}</bdi></div>}
      </div>
      <label className="block"><Lbl>وضعیت سفارش</Lbl>
        <select name="status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${inp} ${invalidCls(state, "status")}`}>
          {Object.entries(ORDER_STATUSES).filter(([k]) => allowed.includes(k)).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <FieldError state={state} name="status" />
      </label>
      <p className="text-xs leading-6 text-mist">
        وضعیت پرداخت فقط توسط درگاه تعیین می‌شود؛ با تأیید پرداخت، سفارش خودکار به «در حال پردازش» می‌رود.
        هزینه‌ی ارسال طبق شیوه‌ی ارسال انتخابی مشتری است (پست پیشتاز: در مبلغ سفارش، تیپاکس و پیک: پس‌کرایه).
      </p>
      <button disabled={pending} className="btn w-full">{pending ? "در حال ذخیره…" : "ذخیره تغییرات"}</button>
      <FormMessage state={state} admin />
    </form>
  );
}
