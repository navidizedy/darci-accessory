"use client";

import Link from "next/link";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div style={{ maxWidth: 480, margin: "80px auto", padding: "0 16px", textAlign: "center" }}>
      <h1 style={{ fontSize: 22, marginBottom: 12 }}>مشکلی پیش آمد</h1>
      <p style={{ color: "#777", lineHeight: 2 }}>متأسفانه خطایی رخ داد. لطفاً دوباره تلاش کنید؛ اگر مشکل ادامه داشت کمی بعد مراجعه کنید.</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 18 }}>
        <button onClick={() => reset()} style={{ padding: "10px 22px", background: "#111", color: "#fff", borderRadius: 8 }}>تلاش دوباره</button>
        <Link href="/" style={{ padding: "10px 22px", border: "1px solid #ccc", borderRadius: 8 }}>صفحه‌ی اصلی</Link>
      </div>
    </div>
  );
}
