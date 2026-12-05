"use client";

import { useState, useTransition } from "react";
import { payOrder } from "@/app/actions/payment";

/** دکمه‌ی «پرداخت / تلاش مجدد برای پرداخت» برای سفارش پرداخت‌نشده */
export function PayButton({ code, retry = false }: { code: string; retry?: boolean }) {
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      <button
        type="button"
        className="v-btn"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg("");
            const r = await payOrder(code);
            if (r.ok) window.location.assign(r.url);
            else setMsg(r.message);
          })
        }
      >
        {pending ? "در حال انتقال به درگاه…" : retry ? "تلاش مجدد برای پرداخت" : "پرداخت سفارش"}
      </button>
      {msg && <p className="v-msg bad" role="alert" style={{ marginTop: 10 }}>{msg}</p>}
    </div>
  );
}
