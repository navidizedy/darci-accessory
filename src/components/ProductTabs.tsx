"use client";

import { useState, type ReactNode } from "react";

type Tab = "desc" | "faq" | "rev";

/** تب «پرسش‌های متداول» فقط وقتی faq داده شده باشد نمایش داده می‌شود؛ توضیحات و دیدگاه‌ها همیشه هستند */
export function ProductTabs({ desc, faq, reviews, count }: { desc: ReactNode; faq: ReactNode | null; reviews: ReactNode; count: string }) {
  const [t, setT] = useState<Tab>("desc");
  return (
    <div>
      <div className="v-tabs" role="tablist">
        <button role="tab" aria-selected={t === "desc"} className={t === "desc" ? "on" : ""} onClick={() => setT("desc")}>توضیحات</button>
        {faq && <button role="tab" aria-selected={t === "faq"} className={t === "faq" ? "on" : ""} onClick={() => setT("faq")}>پرسش‌های متداول</button>}
        <button role="tab" aria-selected={t === "rev"} className={t === "rev" ? "on" : ""} onClick={() => setT("rev")}>دیدگاه‌ها ({count})</button>
      </div>
      <div style={{ paddingTop: 16 }}>{t === "desc" ? desc : t === "faq" && faq ? faq : reviews}</div>
    </div>
  );
}
