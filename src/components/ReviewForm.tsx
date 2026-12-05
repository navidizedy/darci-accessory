"use client";

import Link from "next/link";
import { useState } from "react";
import { submitReview } from "@/app/actions/shop";
import { FieldError, FormMessage, useFormAction } from "./FormKit";

export function ReviewForm({ productId, defaultName, access, loginHref }: { productId: number; defaultName: string; access: "guest" | "not_ordered" | "ok"; loginHref: string }) {
  const { state, pending, formProps } = useFormAction(submitReview, { resetOnSuccess: true });
  const [rating, setRating] = useState(5);
  if (access !== "ok") {
    return (
      <div className="v-box" style={{ maxWidth: 560 }}>
        <h3>ثبت دیدگاه</h3>
        {access === "guest" ? (
          <>
            <p style={{ margin: "8px 0 14px" }}>برای ثبت دیدگاه ابتدا وارد حساب کاربری خود شوید. فقط کاربرانی که این محصول را سفارش داده‌اند می‌توانند دیدگاه ثبت کنند.</p>
            <Link href={loginHref} className="v-btn">ورود به حساب کاربری</Link>
          </>
        ) : (
          <p style={{ margin: "8px 0 0" }}>فقط کاربرانی که این محصول را سفارش داده‌اند می‌توانند برای آن دیدگاه ثبت کنند.</p>
        )}
      </div>
    );
  }
  return (
    <form {...formProps} className="v-box" style={{ maxWidth: 560 }}>
      <h3>ثبت دیدگاه</h3>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating} />
      <div className="v-field">
        <span className="l">امتیاز شما</span>
        <div role="radiogroup" aria-label="امتیاز" className="v-stars" style={{ fontSize: 26, cursor: "pointer" }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} role="radio" aria-checked={rating === n} tabIndex={0} onClick={() => setRating(n)} onKeyDown={(e) => e.key === "Enter" && setRating(n)} style={{ opacity: n <= rating ? 1 : 0.25 }}>★</span>
          ))}
        </div>
        <FieldError state={state} name="rating" />
      </div>
      <label className="v-field"><span className="l">نام</span><input name="name" className="v-in" maxLength={60} defaultValue={defaultName} /><FieldError state={state} name="name" /></label>
      <label className="v-field"><span className="l">دیدگاه</span><textarea name="comment" className="v-in" rows={4} maxLength={1000} /><FieldError state={state} name="comment" /></label>
      <button className="v-btn" disabled={pending}>{pending ? "در حال ارسال…" : "ارسال دیدگاه"}</button>
      <FormMessage state={state} />
    </form>
  );
}
