"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { requestRestockNotify } from "@/app/actions/shop";

const KEY = (id: number) => `darci-notify-${id}`;
const EVT = "darci-notify-change";

const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVT, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(EVT, cb); };
};

/** فرم «موجود شد خبرم کن» برای محصولی که کاملاً ناموجود است؛ بعد از ثبت، (حتی بعد از رفرش) دوباره قابل ثبت نیست */
export function NotifyMe({ productId, defaultPhone = "", alreadyRequested = false }: { productId: number; defaultPhone?: string; alreadyRequested?: boolean }) {
  const [phone, setPhone] = useState(defaultPhone);
  const [res, setRes] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  // برای کاربر مهمان، ثبت‌شدن درخواست در مرورگر هم نگه داشته می‌شود (سرور هم تکراری را رد می‌کند)
  const stored = useSyncExternalStore(
    subscribe,
    () => { try { return localStorage.getItem(KEY(productId)) === "1"; } catch { return false; } },
    () => false,
  );
  const done = alreadyRequested || stored || !!res?.ok;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pending || done) return;
    setRes(null);
    start(async () => {
      const r = await requestRestockNotify(productId, phone);
      setRes(r);
      if (r.ok) {
        try { localStorage.setItem(KEY(productId), "1"); window.dispatchEvent(new Event(EVT)); } catch {}
      }
    });
  };

  return (
    <div className="v-notify">
      <div className="v-notify-head">
        <span className="v-notify-tag">ناموجود</span>
        <h3>این محصول فعلاً ناموجود است</h3>
      </div>
      {done ? (
        <p className="v-msg ok" role="status" style={{ margin: "10px 0 0" }}>✓ {res?.ok ? res.message : "درخواست شما ثبت شده است. به‌محض موجود شدن محصول به شما اطلاع می‌دهیم."}</p>
      ) : (
        <>
          <p>شماره موبایلت را بگذار تا به‌محض موجود شدن، به تو خبر بدهیم.</p>
          <form onSubmit={submit} noValidate>
            <input
              className="v-in v-ltr"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              dir="ltr"
              maxLength={14}
              placeholder="09123456789"
              aria-label="شماره موبایل"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <button className="v-btn" type="submit" disabled={pending}>{pending ? "در حال ثبت…" : "خبرم کن"}</button>
          </form>
        </>
      )}
      {res && !res.ok && <p className="v-err" role="alert" style={{ margin: "8px 0 0" }}>{res.message}</p>}
    </div>
  );
}
