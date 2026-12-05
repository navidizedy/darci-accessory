"use client";

import { useState } from "react";
import { saveArticle, saveBanner, saveClubLevel, saveStory } from "@/app/actions/admin2";
import type { Article, Banner, ClubLevel } from "@/db/schema";
import { FieldError, FormMessage, invalidCls, useFormAction } from "../FormKit";
import { IconUpload } from "../Icons";
import { ColorField } from "./Forms";

const inp = "h-11 w-full border border-bone bg-white px-3 text-sm outline-none focus:border-ink";
const area = "w-full border border-bone bg-white p-3 text-sm leading-7 outline-none focus:border-ink";
const Lbl = ({ children }: { children: React.ReactNode }) => <span className="mb-1.5 block text-xs text-ash">{children}</span>;

export function ImageField({ name, value, onChange, label, error }: { name?: string; value: string; onChange: (v: string) => void; label: string; error?: string }) {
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
      if (r.ok) onChange(d.urls[0]); else setErr(d.error ?? "خطا در آپلود تصویر.");
    } catch { setErr("خطا در ارتباط با سرور."); }
    setBusy(false);
  };
  return (
    <div>
      <Lbl>{label}</Lbl>
      <div className="flex gap-2">
        <input name={name} value={value} onChange={(e) => onChange(e.target.value)} dir="ltr" maxLength={500} placeholder="/uploads/… یا https://…" className={`${inp} ${error ? "!border-red-400" : ""}`} />
        <label className="btn btn-outline btn-sm !h-11 cursor-pointer"><IconUpload width={16} height={16} />{busy ? "…" : "آپلود"}<input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files)} /></label>
      </div>
      {(error || err) && <span role="alert" className="mt-1.5 block text-xs text-red-600">{error || err}</span>}
      {value && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" className="mt-2 h-20 max-w-full bg-linen object-contain" />
      )}
    </div>
  );
}

export const PLACEMENTS: Record<string, string> = {
  hero: "اسلایدر اصلی (بالای صفحه نخست)",
  world: "بلوک دست‌ها ۱ (دو تصویر؛ وارد شدن با اسکرول)",
  promo: "بلوک دست‌ها ۲ (دو تصویر؛ وارد شدن با اسکرول)",
};

export function BannerForm({ banner }: { banner?: Banner }) {
  const { state, pending, formProps } = useFormAction(saveBanner, { resetOnSuccess: !banner });
  const [image, setImage] = useState(banner?.image ?? "");
  const [mobile, setMobile] = useState(banner?.mobileImage ?? "");
  return (
    <form {...formProps} className="grid gap-4 p-5 md:grid-cols-2">
      {banner && <input type="hidden" name="id" value={banner.id} />}
      <label><Lbl>جایگاه *</Lbl>
        <select name="placement" defaultValue={banner?.placement ?? "hero"} className={inp}>{Object.entries(PLACEMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <FieldError state={state} name="placement" /></label>
      <label><Lbl>ترتیب نمایش</Lbl><input name="sortOrder" inputMode="numeric" maxLength={6} defaultValue={banner?.sortOrder ?? 0} className={`${inp} ${invalidCls(state, "sortOrder")}`} /><FieldError state={state} name="sortOrder" /></label>
      <ImageField name="image" label="تصویر * (اسلایدر: پیشنهاد ۲۱:۸ — بلوک دست‌ها: ۴:۳)" value={image} onChange={setImage} error={state?.errors?.image} />
      <ImageField name="mobileImage" label="تصویر موبایل (اختیاری، فقط اسلایدر؛ ۴:۳)" value={mobile} onChange={setMobile} error={state?.errors?.mobileImage} />
      <label><Lbl>متن جایگزین (alt)</Lbl><input name="alt" maxLength={150} defaultValue={banner?.alt} className={inp} /></label>
      <label><Lbl>لینک (اختیاری)</Lbl><input name="link" dir="ltr" maxLength={500} defaultValue={banner?.link} placeholder="/shop/ساعت" className={`${inp} ${invalidCls(state, "link")}`} /><FieldError state={state} name="link" /></label>
      <div className="flex items-center gap-4 md:col-span-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={banner?.isActive ?? true} /> فعال</label>
        <button disabled={pending} className="btn btn-sm">{pending ? "…" : banner ? "ذخیره" : "افزودن بنر"}</button>
        <FormMessage state={state} admin />
      </div>
    </form>
  );
}

type Slide = { image: string; caption: string; link: string };
export function StoryForm({ group }: { group?: { id: number; title: string; cover: string; sortOrder: number; isActive: boolean; slides: Slide[] } }) {
  const { state, pending, formProps } = useFormAction(saveStory, { resetOnSuccess: !group });
  const [cover, setCover] = useState(group?.cover ?? "");
  const [slides, setSlides] = useState<Slide[]>(group?.slides?.length ? group.slides : [{ image: "", caption: "", link: "" }]);
  const upd = (i: number, k: keyof Slide, v: string) => setSlides((s) => s.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <form {...formProps} className="grid gap-4 p-5 md:grid-cols-2">
      {group && <input type="hidden" name="id" value={group.id} />}
      <input type="hidden" name="slides" value={JSON.stringify(slides)} />
      <label><Lbl>عنوان زیر دایره *</Lbl><input name="title" maxLength={30} defaultValue={group?.title} className={`${inp} ${invalidCls(state, "title")}`} /><FieldError state={state} name="title" /></label>
      <label><Lbl>ترتیب نمایش</Lbl><input name="sortOrder" inputMode="numeric" maxLength={6} defaultValue={group?.sortOrder ?? 0} className={inp} /><FieldError state={state} name="sortOrder" /></label>
      <div className="md:col-span-2"><ImageField name="cover" label="تصویر کاور (دایره) *" value={cover} onChange={setCover} error={state?.errors?.cover} /></div>
      <div className="md:col-span-2 space-y-3">
        <Lbl>اسلایدهای استوری * (تصویر عمودی ۹:۱۶ مناسب‌تر است)</Lbl>
        {slides.map((s, i) => (
          <div key={i} className="grid gap-3 border border-bone p-3 md:grid-cols-3">
            <ImageField label={`اسلاید ${i + 1}`} value={s.image} onChange={(v) => upd(i, "image", v)} />
            <label><Lbl>متن (اختیاری)</Lbl><input value={s.caption} maxLength={150} onChange={(e) => upd(i, "caption", e.target.value)} className={inp} /></label>
            <label><Lbl>لینک دکمه «مشاهده»</Lbl><input value={s.link} dir="ltr" maxLength={500} onChange={(e) => upd(i, "link", e.target.value)} placeholder="/product/…" className={inp} />
              {slides.length > 1 && <button type="button" onClick={() => setSlides((x) => x.filter((_, j) => j !== i))} className="mt-2 text-xs text-red-600">حذف اسلاید</button>}</label>
          </div>
        ))}
        {slides.length < 12 && <button type="button" className="btn btn-outline btn-sm" onClick={() => setSlides((s) => [...s, { image: "", caption: "", link: "" }])}>+ افزودن اسلاید</button>}
        <FieldError state={state} name="slides" />
      </div>
      <div className="flex items-center gap-4 md:col-span-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={group?.isActive ?? true} /> فعال</label>
        <button disabled={pending} className="btn btn-sm">{pending ? "…" : group ? "ذخیره" : "افزودن استوری"}</button>
        <FormMessage state={state} admin />
      </div>
    </form>
  );
}

export function ArticleForm({ article }: { article?: Article }) {
  const { state, pending, formProps } = useFormAction(saveArticle, { resetOnSuccess: !article });
  const [image, setImage] = useState(article?.image ?? "");
  return (
    <form {...formProps} className="grid gap-4 p-5 md:grid-cols-2">
      {article && <input type="hidden" name="id" value={article.id} />}
      <label className="md:col-span-2"><Lbl>عنوان *</Lbl><input name="title" maxLength={160} defaultValue={article?.title} className={`${inp} ${invalidCls(state, "title")}`} /><FieldError state={state} name="title" /></label>
      <label><Lbl>نامک</Lbl><input name="slug" dir="ltr" maxLength={120} defaultValue={article?.slug} placeholder="خودکار" className={`${inp} ${invalidCls(state, "slug")}`} /><FieldError state={state} name="slug" /></label>
      <label><Lbl>دسته (مثلاً: استایل مردانه)</Lbl><input name="category" maxLength={60} defaultValue={article?.category} className={inp} /></label>
      <label className="md:col-span-2"><Lbl>خلاصه (برای کارت و سئو)</Lbl><input name="excerpt" maxLength={300} defaultValue={article?.excerpt} className={inp} /></label>
      <div className="md:col-span-2"><ImageField name="image" label="تصویر شاخص" value={image} onChange={setImage} error={state?.errors?.image} /></div>
      <label className="md:col-span-2"><Lbl>متن مقاله * (## تیتر، - مورد لیست، پاراگراف‌ها با خط خالی جدا شوند)</Lbl><textarea name="content" rows={12} maxLength={30000} defaultValue={article?.content} className={`${area} ${invalidCls(state, "content")}`} /><FieldError state={state} name="content" /></label>
      <div className="flex items-center gap-4 md:col-span-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isPublished" defaultChecked={article?.isPublished ?? true} /> منتشر شده</label>
        <button disabled={pending} className="btn btn-sm">{pending ? "…" : article ? "ذخیره" : "افزودن مقاله"}</button>
        <FormMessage state={state} admin />
      </div>
    </form>
  );
}

export function ClubLevelForm({ level }: { level?: ClubLevel }) {
  const { state, pending, formProps } = useFormAction(saveClubLevel, { resetOnSuccess: !level });
  const v = (k: string, d: string) => state?.values?.[k] ?? d;
  return (
    <form {...formProps} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
      {level && <input type="hidden" name="id" value={level.id} />}
      <label><Lbl>نام لیگ *</Lbl><input name="name" maxLength={30} defaultValue={v("name", level?.name ?? "")} className={`${inp} ${invalidCls(state, "name")}`} /><FieldError state={state} name="name" /></label>
      <label><Lbl>درصد تخفیف خودکار *</Lbl><input name="percent" inputMode="numeric" maxLength={3} defaultValue={v("percent", String(level?.percent ?? ""))} className={`${inp} ${invalidCls(state, "percent")}`} /><FieldError state={state} name="percent" /></label>
      <label><Lbl>حداقل مجموع خرید (تومان) *</Lbl><input name="minSpent" inputMode="numeric" maxLength={14} defaultValue={v("minSpent", String(level?.minSpent ?? ""))} className={`${inp} ${invalidCls(state, "minSpent")}`} /><FieldError state={state} name="minSpent" /></label>
      <ColorField name="color" label="رنگ نشان" initial={v("color", level?.color ?? "")} fallback="#9aa0a6" error={state?.errors?.color} />
      <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-4"><input type="checkbox" name="isActive" defaultChecked={level ? level.isActive : true} /> لیگ فعال باشد</label>
      <div className="flex items-center gap-4 sm:col-span-2 lg:col-span-4">
        <button disabled={pending} className="btn btn-sm">{pending ? "…" : level ? "ذخیره تغییرات" : "افزودن لیگ"}</button>
        <FormMessage state={state} admin />
      </div>
    </form>
  );
}
