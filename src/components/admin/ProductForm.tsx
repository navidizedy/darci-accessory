"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { saveProduct } from "@/app/actions/admin";
import { IconClose, IconUpload } from "../Icons";
import { Card } from "./AdminUI";
import { FieldError, invalidCls, useFormAction } from "../FormKit";
import { ColorsEditor, DesignsEditor, FaqEditor, SizesEditor } from "./VariantEditors";
import type { Product } from "@/db/schema";

const L = ({ children }: { children: React.ReactNode }) => <span className="mb-1.5 block text-xs text-ash">{children}</span>;

export function ProductForm({
  product,
  categories,
  selectedCategoryIds = [],
}: {
  product?: Product;
  categories: { id: number; name: string }[];
  /** دسته‌های فعلی محصول؛ دسته‌ی اصلی اول */
  selectedCategoryIds?: number[];
}) {
  const [catIds, setCatIds] = useState<number[]>(selectedCategoryIds);
  const toggleCat = (id: number) => setCatIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const { state, pending, formProps } = useFormAction(saveProduct);
  const [images, setImages] = useState<string[]>(product?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");
  const [url, setUrl] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setErr("");
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("files", f));
    try {
      const r = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const d = await r.json();
      if (!r.ok) setErr(d.error ?? "خطا در آپلود");
      else setImages((p) => [...p, ...d.urls]);
    } catch {
      setErr("خطا در ارتباط با سرور");
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const move = (i: number, d: number) =>
    setImages((p) => {
      const n = [...p];
      const j = i + d;
      if (j < 0 || j >= n.length) return p;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  /** انتقال تصویر از جایگاه from به جایگاه to (برای کشیدن و رها کردن و دکمه‌ی «اصلی کن») */
  const moveTo = (from: number, to: number) =>
    setImages((p) => {
      if (from === to || from < 0 || to < 0 || from >= p.length || to >= p.length) return p;
      const n = [...p];
      const [x] = n.splice(from, 1);
      n.splice(to, 0, x);
      return n;
    });

  const inp = "h-11 w-full border border-bone bg-white px-3 text-sm outline-none focus:border-ink";

  return (
    <form {...formProps} className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      {product && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="images" value={JSON.stringify(images)} />

      <div className="space-y-6">
        <Card title="اطلاعات اصلی">
          <div className="grid gap-5 p-5 md:grid-cols-2">
            <label className="md:col-span-2"><L>نام محصول *</L><input name="name" defaultValue={product?.name} maxLength={150} className={`${inp} ${invalidCls(state, "name")}`} /><FieldError state={state} name="name" /></label>
            <label><L>نامک (آدرس صفحه)</L><input name="slug" dir="ltr" defaultValue={product?.slug} maxLength={120} placeholder="خودکار از نام" className={`${inp} ${invalidCls(state, "slug")}`} /><FieldError state={state} name="slug" /></label>
            <label><L>کد محصول (SKU)</L><input name="sku" dir="ltr" defaultValue={product?.sku} maxLength={40} className={`${inp} ${invalidCls(state, "sku")}`} /><FieldError state={state} name="sku" /></label>
            <label className="mb-4 block md:col-span-2"><L>توضیح کوتاه (زیر عنوان محصول؛ هر خط یک نکته)</L>
                <textarea name="shortDescription" rows={4} maxLength={600} defaultValue={product?.shortDescription} className="w-full border border-bone bg-white p-3 text-sm leading-7 outline-none focus:border-ink" />
                <FieldError state={state} name="shortDescription" /></label>
              <label className="md:col-span-2">
              <L>توضیحات کامل (## عنوان، - مورد لیست) (پاراگراف‌ها را با یک خط خالی جدا کنید)</L>
              <textarea name="description" rows={7} maxLength={5000} defaultValue={product?.description} className="w-full border border-bone bg-white p-3 text-sm leading-7 outline-none focus:border-ink" />
              <FieldError state={state} name="description" />
            </label>
          </div>
        </Card>

        <Card title="گزینه‌های محصول (رنگ، طرح، سایز)">
          <div className="space-y-7 p-5">
            <div>
              <L>رنگ‌ها (اگر محصول چند رنگ دارد، انتخاب رنگ هنگام خرید الزامی است؛ قیمت هر رنگ اختیاری است و اگر خالی بماند قیمت طرح یا محصول اعمال می‌شود. گزینه‌ی «ناموجود» رنگ را در صفحه محصول غیرفعال می‌کند)</L>
              <ColorsEditor initial={product?.colors ?? []} soldOut={product?.soldOutOptions?.colors} />
              <FieldError state={state} name="colors" />
            </div>
            <div>
              <L>طرح‌ها (اگر پر باشد، انتخاب طرح هنگام خرید الزامی است؛ قیمت هر طرح اختیاری است و اگر خالی بماند قیمت محصول اعمال می‌شود. گزینه‌ی «ناموجود» طرح را در صفحه محصول غیرفعال می‌کند)</L>
              <DesignsEditor designs={product?.designs ?? []} prices={product?.designPrices ?? {}} soldOut={product?.soldOutOptions?.designs} />
              <FieldError state={state} name="designs" />
              <span className="mt-1.5 block text-[0.7rem] text-mist">قیمت اصلی محصول (ستون کناری) برای طرح‌های بدون قیمت و برای فیلتر و مرتب‌سازی قیمت استفاده می‌شود؛ بهتر است کمترین قیمت باشد.</span>
            </div>
            <div>
              <L>سایزها (اگر پر باشد، انتخاب سایز هنگام خرید الزامی است؛ گزینه‌ی «ناموجود» سایز را در صفحه محصول غیرفعال می‌کند)</L>
              <SizesEditor sizes={product?.sizes ?? []} soldOut={product?.soldOutOptions?.sizes} />
              <FieldError state={state} name="sizes" />
              <span className="mt-1.5 block text-[0.7rem] text-mist">اگر همه‌ی گزینه‌های یک گروه (مثلاً همه‌ی رنگ‌ها) ناموجود شوند، کل محصول ناموجود نمایش داده می‌شود و فرم «موجود شد خبرم کن» فعال می‌شود.</span>
            </div>
          </div>
        </Card>

        <Card title="پرسش‌های متداول (اختیاری)">
          <div className="space-y-3 p-5">
            <FaqEditor initial={product?.faq ?? []} />
            <FieldError state={state} name="faq" />
            <p className="text-xs text-mist">اگر برای این محصول پرسشی ثبت نکنید، تب «پرسش‌های متداول» در صفحه محصول نمایش داده نمی‌شود.</p>
          </div>
        </Card>

        <Card title="تصاویر محصول">
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {images.map((src, i) => {
                const nav = "grid h-9 w-9 place-items-center rounded-md border border-bone bg-white text-ink transition-colors hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-ink";
                return (
                  <div
                    key={src + i}
                    draggable
                    onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }}
                    onDragOver={(e) => { if (dragFrom === null) return; e.preventDefault(); if (dragOver !== i) setDragOver(i); }}
                    onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) moveTo(dragFrom, i); setDragFrom(null); setDragOver(null); }}
                    onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
                    className={`overflow-hidden rounded-lg border bg-white transition-all md:cursor-grab ${i === 0 ? "border-ink" : "border-bone"} ${dragFrom === i ? "opacity-40" : ""} ${dragOver === i && dragFrom !== i ? "ring-2 ring-ink ring-offset-2" : ""}`}
                  >
                    <div className="relative aspect-[4/5] bg-linen">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`تصویر ${i + 1}`} draggable={false} className="h-full w-full object-cover" />
                      <span className={`absolute start-1.5 top-1.5 rounded px-2 py-0.5 text-[0.7rem] font-bold ${i === 0 ? "bg-ink text-paper" : "bg-white/90 text-ink"}`}>
                        {i === 0 ? "★ تصویر اصلی" : `${i + 1}`}
                      </span>
                      <button type="button" onClick={() => setImages((p) => p.filter((_, k) => k !== i))} className="absolute end-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full bg-white text-ink shadow transition-colors hover:bg-red-600 hover:text-white" aria-label={`حذف تصویر ${i + 1}`} title="حذف تصویر"><IconClose width={14} height={14} /></button>
                    </div>
                    <div className="flex items-center justify-between gap-1 bg-linen p-1.5">
                      {/* اول لیست سمت راست است: فلش راست = جلوتر، فلش چپ = عقب‌تر */}
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className={nav} aria-label={`انتقال تصویر ${i + 1} به راست (جلوتر)`} title="انتقال به راست">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                      </button>
                      {i === 0 ? (
                        <span className="text-[0.7rem] text-ash">اصلی</span>
                      ) : (
                        <button type="button" onClick={() => moveTo(i, 0)} className="flex h-9 items-center gap-1 rounded-md border border-bone bg-white px-2 text-[0.7rem] font-semibold text-ink transition-colors hover:bg-ink hover:text-paper" title="تبدیل به تصویر اصلی">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" /></svg>
                          اصلی کن
                        </button>
                      )}
                      <button type="button" onClick={() => move(i, 1)} disabled={i === images.length - 1} className={nav} aria-label={`انتقال تصویر ${i + 1} به چپ (عقب‌تر)`} title="انتقال به چپ">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" transform="matrix(-1 0 0 1 24 0)" /></svg>
                      </button>
                    </div>
                  </div>
                );
              })}
              <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-lg gap-2 border border-dashed border-mist text-xs text-ash transition-colors hover:border-ink hover:text-ink">
                <IconUpload width={22} height={22} />
                {uploading ? "در حال آپلود…" : "آپلود تصویر"}
                <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
              </label>
            </div>
            <div className="flex gap-2">
              <input value={url} onChange={(e) => setUrl(e.target.value)} dir="ltr" placeholder="یا آدرس تصویر را وارد کنید (https://…)" className={inp} />
              <button type="button" className="btn btn-outline btn-sm !h-11" onClick={() => { if (url.trim()) { setImages((p) => [...p, url.trim()]); setUrl(""); } }}>افزودن</button>
            </div>
            {err && <p className="text-sm text-red-600">{err}</p>}
            <FieldError state={state} name="images" />
            <p className="text-xs text-mist">تصویر اول (سمت راست) به‌عنوان تصویر اصلی محصول نمایش داده می‌شود. با فلش‌های زیر هر تصویر جای آن را عوض کنید، با «اصلی کن» آن را به اول لیست ببرید، یا در دسکتاپ تصویر را بکشید و روی جایگاه دلخواه رها کنید.</p>
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="قیمت و موجودی">
          <div className="space-y-5 p-5">
            <label className="block"><L>قیمت (تومان) *</L><input name="price" inputMode="numeric" maxLength={15} defaultValue={product?.price} className={`${inp} ${invalidCls(state, "price")}`} /><FieldError state={state} name="price" /></label>
            <label className="block"><L>قیمت با تخفیف (اختیاری)</L><input name="salePrice" inputMode="numeric" maxLength={15} defaultValue={product?.salePrice ?? ""} className={`${inp} ${invalidCls(state, "salePrice")}`} /><FieldError state={state} name="salePrice" /></label>
            <label className="block"><L>قیمت خرید / تمام‌شده (اختیاری، برای گزارش سود)</L><input name="costPrice" inputMode="numeric" maxLength={15} defaultValue={product?.costPrice ? product.costPrice : ""} className={`${inp} ${invalidCls(state, "costPrice")}`} /><FieldError state={state} name="costPrice" /></label>
            <label className="block"><L>موجودی انبار *</L><input name="stock" inputMode="numeric" maxLength={8} defaultValue={product?.stock ?? 0} className={`${inp} ${invalidCls(state, "stock")}`} /><FieldError state={state} name="stock" /></label>
          </div>
        </Card>
        <Card title="دسته‌بندی و وضعیت">
          <div className="space-y-5 p-5">
            <div>
              <L>دسته‌بندی‌ها * (می‌توانید چند دسته انتخاب کنید)</L>
              {catIds.map((id) => <input key={id} type="hidden" name="categoryIds" value={id} />)}
              {categories.length === 0 ? (
                <p className="text-xs text-mist">هنوز دسته‌بندی‌ای تعریف نشده است. ابتدا از بخش دسته‌بندی‌ها یک دسته بسازید.</p>
              ) : (
                <div className="max-h-52 space-y-1 overflow-y-auto border border-bone bg-white p-2">
                  {categories.map((c) => (
                    <label key={c.id} className="flex cursor-pointer items-center gap-3 px-2 py-1.5 text-sm hover:bg-linen">
                      <input type="checkbox" checked={catIds.includes(c.id)} onChange={() => toggleCat(c.id)} className="h-4 w-4" />
                      <span className="flex-1">{c.name}</span>
                      {catIds[0] === c.id && <span className="bg-ink px-1.5 py-0.5 text-[0.65rem] text-paper">اصلی</span>}
                    </label>
                  ))}
                </div>
              )}
              <p className="mt-2 text-xs leading-6 text-mist">محصول در همه‌ی دسته‌های انتخاب‌شده نمایش داده می‌شود. اولین دسته‌ای که انتخاب کنید «دسته‌ی اصلی» است (برای مسیر صفحه و محصولات مشابه). انتخاب حداقل یک دسته‌بندی الزامی است.</p>
              <FieldError state={state} name="categoryIds" />
            </div>
            <div>
              <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="isActive" defaultChecked={product ? product.isActive && product.stock > 0 : true} className="h-4 w-4" /> موجود (قابل سفارش)</label>
              <p className="mt-2 text-xs leading-6 text-mist">اگر علامت را بردارید محصول در فروشگاه با برچسب «ناموجود» نمایش داده می‌شود و سفارش آن ممکن نیست. محصول با موجودی انبار صفر همیشه ناموجود است.</p>
            </div>
          </div>
        </Card>
        {state && !state.ok && (
          <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {state.errors && Object.keys(state.errors).length > 0 ? "لطفاً موارد مشخص‌شده در فرم را اصلاح کنید." : state.message}
          </p>
        )}
        <div className="flex gap-3">
          <button disabled={pending || uploading} className="btn flex-1">{pending ? "در حال ذخیره…" : product ? "ذخیره تغییرات" : "ایجاد محصول"}</button>
          <Link href="/admin/products" className="btn btn-outline">انصراف</Link>
        </div>
      </div>
    </form>
  );
}
