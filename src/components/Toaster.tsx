"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import "./toaster.css";

type Tone = "success" | "error" | "info";

type ToastAction = { label: string; href?: string; onClick?: () => void };
type ToastOptions = { action?: ToastAction; duration?: number };

export type ConfirmOptions = {
  title?: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger: دکمه‌ی تأیید قرمز (حذف و کارهای برگشت‌ناپذیر) */
  tone?: "danger" | "default";
};

type ToastItem = { id: number; tone: Tone; text: string; action?: ToastAction; duration: number };
type ConfirmState = ConfirmOptions & { resolve: (ok: boolean) => void };

type Api = {
  success: (text: string, opts?: ToastOptions) => void;
  error: (text: string, opts?: ToastOptions) => void;
  info: (text: string, opts?: ToastOptions) => void;
  /** تأیید با Toast؛ true یعنی کاربر تأیید کرد */
  confirm: (opts?: ConfirmOptions) => Promise<boolean>;
};

const ToastCtx = createContext<Api | null>(null);

export function useToast() {
  const c = useContext(ToastCtx);
  if (!c) throw new Error("useToast must be used inside ToastProvider");
  return c;
}

const ICONS: Record<Tone, ReactNode> = {
  success: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  error: <path d="M12 7v6M12 16.5v.5" />,
  info: <path d="M12 11v6M12 7.5v.5" />,
};

const TrashIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8L18 7M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7" />
  </svg>
);

const WarnIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 8v5M12 16.5v.5" />
    <path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />
  </svg>
);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const seq = useRef(0);
  const pending = useRef<ConfirmState | null>(null);

  const dismiss = useCallback((id: number) => setItems((p) => p.filter((t) => t.id !== id)), []);

  const push = useCallback((tone: Tone, text: string, opts?: ToastOptions) => {
    const id = ++seq.current;
    setItems((p) => [...p.slice(-3), { id, tone, text, action: opts?.action, duration: opts?.duration ?? 3500 }]);
  }, []);

  const settle = useCallback((ok: boolean) => {
    pending.current?.resolve(ok);
    pending.current = null;
    setConfirmState(null);
  }, []);

  const confirm = useCallback((opts: ConfirmOptions = {}) => {
    pending.current?.resolve(false);
    return new Promise<boolean>((resolve) => {
      const next = { ...opts, resolve };
      pending.current = next;
      setConfirmState(next);
    });
  }, []);

  const api = useMemo<Api>(
    () => ({
      success: (t, o) => push("success", t, o),
      error: (t, o) => push("error", t, o),
      info: (t, o) => push("info", t, o),
      confirm,
    }),
    [push, confirm],
  );

  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="tt-stack" aria-live="polite">
        {items.map((t) => (
          <ToastCard key={t.id} item={t} onClose={dismiss} />
        ))}
      </div>
      {confirmState && <ConfirmToast state={confirmState} onSettle={settle} />}
    </ToastCtx.Provider>
  );
}

function ToastCard({ item, onClose }: { item: ToastItem; onClose: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(item.duration);

  useEffect(() => {
    if (paused) return;
    const start = Date.now();
    const t = setTimeout(() => onClose(item.id), left.current);
    return () => {
      clearTimeout(t);
      left.current -= Date.now() - start;
    };
  }, [paused, item.id, onClose]);

  const { action } = item;
  return (
    <div className={`tt tt-${item.tone}`} role={item.tone === "error" ? "alert" : "status"} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <span className="tt-ic" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">{ICONS[item.tone]}</svg>
      </span>
      <span className="tt-tx">{item.text}</span>
      {action?.href && <Link href={action.href} className="tt-act" onClick={() => onClose(item.id)}>{action.label}</Link>}
      {action?.onClick && (
        <button type="button" className="tt-act" onClick={() => { action.onClick?.(); onClose(item.id); }}>{action.label}</button>
      )}
      <button type="button" className="tt-x" onClick={() => onClose(item.id)} aria-label="بستن">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
      <i className="tt-bar" style={{ animationDuration: `${item.duration}ms`, animationPlayState: paused ? "paused" : "running" }} />
    </div>
  );
}

function ConfirmToast({ state, onSettle }: { state: ConfirmState; onSettle: (ok: boolean) => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const danger = state.tone === "danger";

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSettle(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onSettle]);

  return (
    <div className="tt-veil" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onSettle(false); }}>
      <div className={`tt-confirm ${danger ? "danger" : ""}`} role="alertdialog" aria-modal="true" aria-labelledby="tt-c-title">
        <span className="tt-cic" aria-hidden="true">{danger ? <TrashIcon /> : <WarnIcon />}</span>
        <div className="tt-cbody">
          <b id="tt-c-title">{state.title ?? "آیا مطمئن هستید؟"}</b>
          {state.message && <p>{state.message}</p>}
          <div className="tt-cact">
            <button type="button" className="tt-btn ghost" ref={cancelRef} onClick={() => onSettle(false)}>{state.cancelLabel ?? "انصراف"}</button>
            <button type="button" className={`tt-btn ${danger ? "danger" : "solid"}`} onClick={() => onSettle(true)}>{state.confirmLabel ?? "تأیید"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
