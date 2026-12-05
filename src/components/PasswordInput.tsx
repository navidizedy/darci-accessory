"use client";

import { useState } from "react";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /** سمت فیزیکی دکمه‌ی چشم (پیش‌فرض چپ) */
  side?: "left" | "right";
};

/** فیلد رمز عبور با دکمه‌ی چشم برای نمایش/پنهان کردن رمز */
export function PasswordInput({ side = "left", style, ...rest }: Props) {
  const [show, setShow] = useState(false);
  return (
    <span style={{ position: "relative", display: "block" }}>
      <input
        {...rest}
        type={show ? "text" : "password"}
        style={{ ...style, [side === "left" ? "paddingLeft" : "paddingRight"]: 44 }}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "پنهان کردن رمز عبور" : "نمایش رمز عبور"}
        aria-pressed={show}
        title={show ? "پنهان کردن رمز" : "نمایش رمز"}
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          [side]: 6,
          width: 36,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "transparent",
          border: 0,
          padding: 0,
          cursor: "pointer",
          color: "#777",
        }}
      >
        {show ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </span>
  );
}
