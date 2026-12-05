"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useShop } from "./CartProvider";
import { checkCoupon, placeOrder } from "@/app/actions/shop";
import { useToast } from "./Toaster";
import { PROVINCES, formatNumber, normalizeFa, toFa } from "@/lib/format";
import { SHIPPING_LIST, SHIPPING_METHODS, courierAvailable, type ShippingId } from "@/lib/shipping";
import { NO_CANCEL_TEXT, RETURN_SHORT_TEXT } from "@/lib/policy";

const num = (n: number) => toFa(formatNumber(n));

/** عدد + «تومان» کوچک‌تر و کم‌رنگ */
const Price = ({ n, strong }: { n: number; strong?: boolean }) => (
  <span className={`vc-price ${strong ? "strong" : ""}`}>
    <b>{num(n)}</b> <small>تومان</small>
  </span>
);

const TrashIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8L18 7M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7" /></svg>
);

const STEPS = ["سبد خرید", "اطلاعات و ارسال", "پرداخت"];

/** نوار مراحل خرید؛ مرحله‌ی فعلی و خط تا مرحله‌ی بعد پررنگ می‌شود */
function CartSteps({ current }: { current: number }) {
  const fill = Math.min(current + 1, STEPS.length - 1) * 50;
  return (
    <ol className="vc-steps" aria-label="مراحل خرید">
      <li className="track" aria-hidden="true"><i style={{ width: `${fill}%` }} /></li>
      {STEPS.map((t, i) => (
        <li key={t} className={i <= current ? "on" : ""} aria-current={i === current ? "step" : undefined}>
          <span className="dot" />
          <span className="lb">{t}</span>
        </li>
      ))}
    </ol>
  );
}

function PageHead({ eyebrow, title, step }: { eyebrow: ReactNode; title: string; step: number }) {
  return (
    <>
      <div className="vc-eyebrow">{eyebrow}</div>
      <h1 className="vc-title">{title}</h1>
      <CartSteps current={step} />
    </>
  );
}

function EmptyCart() {
  return (
    <div className="vc-empty">
      <h2>سبد خریدتان خالی است</h2>
      <p>یک گشت‌وگذار در فروشگاه بزنید.</p>
      <Link href="/shop" className="v-btn">رفتن به فروشگاه</Link>
    </div>
  );
}

/** کد تخفیف در مرحله‌ی تکمیل سفارش؛ مبلغ تخفیف همیشه از سرور و بر اساس کالاهای سبد (و کاربر واردشده) محاسبه می‌شود */
function useCoupon() {
  const { items, couponCode, setCouponCode, subtotal, ready } = useShop();
  const [input, setInput] = useState("");
  const [amount, setAmount] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const payload = useMemo(() => items.map((i) => ({ id: i.id, qty: i.qty, design: i.design, color: i.color, size: i.size })), [items]);
  const sig = JSON.stringify(payload);

  useEffect(() => {
    if (!ready || !couponCode || subtotal <= 0) return;
    let live = true;
    checkCoupon(couponCode, JSON.parse(sig)).then((r) => {
      if (!live) return;
      if (r.ok) { setAmount(r.discount); setSkipped(r.skipped); }
      else {
        setCouponCode("");
        setAmount(0);
        setSkipped(0);
        setMsg({ ok: false, text: r.message });
      }
    });
    return () => { live = false; };
  }, [ready, couponCode, sig, subtotal, setCouponCode]);

  const apply = () =>
    start(async () => {
      const r = await checkCoupon(input, payload);
      if (r.ok) {
        setAmount(r.discount);
        setSkipped(r.skipped);
        setCouponCode(r.code);
        setInput("");
        setMsg({ ok: true, text: `کد ${r.code} اعمال شد.` });
      } else {
        setMsg({ ok: false, text: r.message });
      }
    });
  const drop = () => { setCouponCode(""); setAmount(0); setSkipped(0); setMsg(null); };

  const discount = couponCode ? Math.min(amount, subtotal) : 0;
  return { code: couponCode, input, setInput, discount, skipped, msg, pending, apply, drop };
}

function CouponBox({ c }: { c: ReturnType<typeof useCoupon> }) {
  return (
    <div className="vc-coupon">
      <div className="row">
        <input
          className="vc-in v-ltr"
          placeholder="کد تخفیف"
          aria-label="کد تخفیف"
          value={c.code || c.input}
          readOnly={!!c.code}
          onChange={(e) => c.setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!c.code && c.input.trim()) c.apply(); } }}
          maxLength={30}
        />
        {c.code ? (
          <button type="button" className="vc-sbtn" onClick={c.drop}>حذف</button>
        ) : (
          <button type="button" className="vc-sbtn" onClick={c.apply} disabled={c.pending || !c.input.trim()}>اعمال</button>
        )}
      </div>
      {c.msg && <p className={`v-msg ${c.msg.ok ? "ok" : "bad"}`} role="status">{c.msg.text}</p>}
      {c.code && c.skipped > 0 && <p className="v-msg" role="status" style={{ color: "var(--c-muted)" }}>این کد روی کالاهای دارای تخفیف اعمال نمی‌شود ({toFa(c.skipped)} قلم مشمول نشد).</p>}
    </div>
  );
}

export function CartView({ loggedIn }: { loggedIn: boolean }) {
  const { items, ready, subtotal, setQty, remove, clear } = useShop();
  const toast = useToast();
  const clearCart = async () => {
    const ok = await toast.confirm({
      title: "خالی کردن سبد خرید؟",
      message: `همه‌ی ${toFa(items.length)} قلم کالای سبد خریدتان حذف می‌شود و این کار قابل بازگشت نیست.`,
      confirmLabel: "بله، خالی کن",
      tone: "danger",
    });
    if (!ok) return;
    clear();
    toast.success("سبد خرید خالی شد.");
  };
  const eyebrow = ready ? `${toFa(items.length)} قلم کالا` : "\u00A0";

  if (!ready)
    return (
      <>
        <PageHead eyebrow={eyebrow} title="سبد خرید" step={0} />
        <div className="vc-skel" />
      </>
    );
  if (!items.length)
    return (
      <>
        <PageHead eyebrow={eyebrow} title="سبد خرید" step={0} />
        <EmptyCart />
      </>
    );

  return (
    <>
      <PageHead eyebrow={eyebrow} title="سبد خرید" step={0} />
      <div className="vc-grid">
        <section className="vc-list" aria-label="اقلام سبد خرید">
          {items.map((i) => {
            const href = `/product/${encodeURIComponent(i.slug)}`;
            const opts = [i.design && `طرح: ${i.design}`, i.color && `رنگ: ${i.color}`, i.size && `سایز: ${i.size}`].filter(Boolean);
            return (
              <article key={i.key} className="vc-item">
                <Link href={href} className="img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={i.image} alt={i.name} /></Link>
                <div className="info">
                  <Link href={href} className="nm">{i.name}</Link>
                  {opts.length > 0 && <div className="opts">{opts.map((o, k) => <span key={k}>{o}</span>)}</div>}
                  <div className="qrow">
                    <div className="vc-qty">
                      <button type="button" onClick={() => setQty(i.key, i.qty - 1)} disabled={i.qty <= 1} aria-label="کاهش تعداد">−</button>
                      <span aria-live="polite">{toFa(i.qty)}</span>
                      <button type="button" onClick={() => setQty(i.key, i.qty + 1)} disabled={i.qty >= i.stock} aria-label="افزایش تعداد">+</button>
                    </div>
                    <small className="unit">{toFa(i.qty)} × {num(i.price)}</small>
                  </div>
                </div>
                <div className="side">
                  <button type="button" className="vc-rm" onClick={() => remove(i.key)} aria-label={`حذف ${i.name} از سبد خرید`} title="حذف"><TrashIcon /></button>
                  <Price n={i.price * i.qty} strong />
                </div>
              </article>
            );
          })}
          <button type="button" className="vc-clear" onClick={clearCart}>
            <TrashIcon size={14} />خالی کردن سبد
          </button>
        </section>

        <aside className="vc-card vc-sum">
          <h2>خلاصه سفارش</h2>
          <div className="line"><span>جمع کالاها</span><b>{num(subtotal)}</b></div>
          <div className="line"><span>هزینه ارسال</span><b>در مرحله‌ی بعد</b></div>
          <div className="line total"><span>جمع سبد خرید</span><Price n={subtotal} strong /></div>
          <p className="note">شیوه‌ی ارسال (پست پیشتاز، تیپاکس یا پیک)، کد تخفیف و تخفیف کلاب مشتریان در مرحله‌ی بعد انتخاب و اعمال می‌شود.</p>
          <Link href={loggedIn ? "/checkout" : "/login?next=/checkout"} className="v-btn vc-btn block">
            {loggedIn ? "ادامه و پرداخت" : "ورود و ادامه‌ی خرید"}
          </Link>
          <Link href="/shop" className="v-btn ghost vc-btn block">ادامه خرید</Link>
        </aside>
      </div>
    </>
  );
}

/** لیست کشویی قابل جستجو؛ فقط مقدارهای موجود در لیست پذیرفته می‌شود */
function Combo({ value, onChange, options, placeholder, label }: { value: string; onChange: (v: string) => void; options: string[]; placeholder: string; label: string }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useMemo(() => {
    const n = normalizeFa(q.trim());
    return n ? options.filter((o) => normalizeFa(o).includes(n)) : options;
  }, [q, options]);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const pick = (o: string) => { onChange(o); setOpen(false); setQ(""); };
  return (
    <div className="vc-combo" ref={box}>
      <input
        className="vc-in"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={label}
        autoComplete="off"
        placeholder={placeholder}
        value={open ? q : value}
        onFocus={() => { setOpen(true); setQ(""); setHi(0); }}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, list.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && open) { e.preventDefault(); if (list[hi]) pick(list[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      <svg className="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      {open && (
        <ul className="vc-opts" role="listbox" id={listId}>
          {list.length === 0 && <li className="none">موردی پیدا نشد</li>}
          {list.map((o, i) => (
            <li key={o} role="option" aria-selected={o === value} className={`${i === hi ? "hi" : ""} ${o === value ? "sel" : ""}`} onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setHi(i)}>{o}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Addr = { id: number; title: string; receiver: string; phone: string; province: string; city: string; address: string; postalCode: string; isDefault: boolean };

export function CheckoutView({ user, addresses, club }: { user: { name: string; phone: string }; addresses: Addr[]; club?: { name: string; percent: number } }) {
  const router = useRouter();
  const { items, ready, subtotal, clear } = useShop();
  const coupon = useCoupon();
  const def = addresses.find((a) => a.isDefault) ?? addresses[0];
  const [sel, setSel] = useState<number | 0>(def?.id ?? 0);
  const cur = addresses.find((a) => a.id === sel);
  const [f, setF] = useState({
    name: cur?.receiver ?? (user.name !== "کاربر" ? user.name : ""), phone: cur?.phone ?? user.phone,
    province: cur?.province ?? "", city: cur?.city ?? "", address: cur?.address ?? "", postalCode: cur?.postalCode ?? "", note: "",
  });
  const [ship, setShip] = useState<ShippingId>("post");
  const [err, setErr] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  // بعد از ثبت موفق سفارش، تا لحظه‌ی انتقال به صفحه‌ی بعد، پیام «سبد خالی است» نشان داده نشود
  const [redirecting, setRedirecting] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const pick = (a: Addr | null) => {
    setSel(a?.id ?? 0);
    setF((p) => ({ ...p, name: a?.receiver ?? p.name, phone: a?.phone ?? p.phone, province: a?.province ?? "", city: a?.city ?? "", address: a?.address ?? "", postalCode: a?.postalCode ?? "" }));
  };

  const head = <PageHead eyebrow="آخرین قدم" title="تکمیل سفارش" step={1} />;
  if (!ready || redirecting) return <>{head}<div className="vc-skel" /></>;
  if (!items.length) return <>{head}<EmptyCart /></>;

  const discount = coupon.discount;
  const clubOff = club && club.percent > 0 ? Math.floor(((subtotal - discount) * club.percent) / 100) : 0;
  // پیک فقط برای تهران و کرج؛ اگر نشانی تغییر کند و پیک مجاز نباشد، به پست پیشتاز برمی‌گردد
  const courierOk = courierAvailable(f.province, f.city);
  const shipSel: ShippingId = ship === "courier" && !courierOk ? "post" : ship;
  const shipping = SHIPPING_METHODS[shipSel];
  const total = subtotal - discount - clubOff + shipping.cost;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setErrs({});
    start(async () => {
      const r = await placeOrder({ items: items.map((i) => ({ id: i.id, qty: i.qty, design: i.design, color: i.color, size: i.size })), ...f, shipping: shipSel, paymentMethod: "gateway", coupon: coupon.code });
      if (r.ok) {
        setRedirecting(true);
        clear();
        // درگاه متصل باشد مستقیم به درگاه می‌رود؛ وگرنه صفحه‌ی نتیجه‌ی سفارش
        if (r.payUrl) window.location.assign(r.payUrl);
        else router.push(`/order/result?code=${r.code}`);
      }
      else { setErr(r.message); setErrs(r.errors ?? {}); }
    });
  };
  const fieldErr = (k: string) => (errs[k] ? <span className="v-err" role="alert">{errs[k]}</span> : null);

  return (
    <>
      {head}
      <form className="vc-grid" onSubmit={submit} noValidate>
        <div className="vc-stack">
          {addresses.length > 0 && (
            <section className="vc-card">
              <h2>نشانی‌های ذخیره‌شده</h2>
              <div className="vc-choices">
                {addresses.map((a) => (
                  <label key={a.id} className={`vc-choice ${sel === a.id ? "on" : ""}`}>
                    <input type="radio" name="addr" checked={sel === a.id} onChange={() => pick(a)} />
                    <span className="tx"><b>{a.title || a.receiver}</b><small>{a.province}، {a.city}، {a.address}</small></span>
                  </label>
                ))}
                <label className={`vc-choice ${sel === 0 ? "on" : ""}`}>
                  <input type="radio" name="addr" checked={sel === 0} onChange={() => pick(null)} />
                  <span className="tx"><b>نشانی جدید</b></span>
                </label>
              </div>
            </section>
          )}

          <section className="vc-card">
            <h2>آدرس تحویل</h2>
            <div className="vc-grid2">
              <label className="vc-field"><span className="l">نام گیرنده</span><input className="vc-in" value={f.name} onChange={set("name")} maxLength={60} autoComplete="name" />{fieldErr("name")}</label>
              <label className="vc-field"><span className="l">موبایل گیرنده</span><input className="vc-in v-ltr" inputMode="tel" value={f.phone} onChange={set("phone")} maxLength={14} autoComplete="tel" />{fieldErr("phone")}</label>
              <div className="vc-field"><span className="l">استان</span><Combo label="استان" placeholder="انتخاب یا جستجوی استان" options={PROVINCES} value={f.province} onChange={(v) => setF((p) => ({ ...p, province: v }))} />{fieldErr("province")}</div>
              <label className="vc-field"><span className="l">شهر</span><input className="vc-in" placeholder="نام شهر" value={f.city} onChange={set("city")} maxLength={40} />{fieldErr("city")}</label>
              <label className="vc-field"><span className="l">کد پستی</span><input className="vc-in v-ltr" inputMode="numeric" value={f.postalCode} onChange={set("postalCode")} maxLength={10} />{fieldErr("postalCode")}</label>
            </div>
            <label className="vc-field"><span className="l">نشانی کامل</span><textarea className="vc-in" rows={3} value={f.address} onChange={set("address")} maxLength={400} />{fieldErr("address")}</label>
            <label className="vc-field last"><span className="l">توضیح برای سفارش (اختیاری)</span><textarea className="vc-in" rows={2} placeholder="مثلاً: بعدازظهر تحویل بدهید" value={f.note} onChange={set("note")} maxLength={300} />{fieldErr("note")}</label>
          </section>

          <section className="vc-card">
            <h2>شیوهٔ ارسال</h2>
            <div className="vc-choices">
              {SHIPPING_LIST.map((m) => {
                const off = m.id === "courier" && !courierOk;
                return (
                  <label key={m.id} className={`vc-opt ${shipSel === m.id ? "on" : ""} ${off ? "off" : ""}`}>
                    <input type="radio" name="ship" checked={shipSel === m.id} disabled={off} onChange={() => setShip(m.id)} />
                    <span className="ic" aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7.5" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" /></svg>
                    </span>
                    <span className="tx">
                      <b>{m.label}</b>
                      <small>{m.desc}</small>
                      {off && <span className="why">برای فعال شدن، استان و شهر را «تهران» یا «کرج» انتخاب کنید.</span>}
                    </span>
                    <span className="pr">{m.short}</span>
                  </label>
                );
              })}
            </div>
            {fieldErr("shipping")}
          </section>

          <section className="vc-card">
            <h2>روش پرداخت</h2>
            <label className="vc-opt on">
              <input type="radio" name="pay" checked readOnly />
              <span className="ic pay" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M3 10.5h18M7 15h3" /></svg>
              </span>
              <span className="tx"><b>درگاه بانکی</b><small>پرداخت امن آنلاین</small></span>
            </label>
          </section>
        </div>

        <aside className="vc-card vc-sum">
          <h2>سفارش شما</h2>
          <div className="vc-lines">
            {items.map((i) => {
              const o = [i.design, i.color, i.size].filter(Boolean).join("، ");
              return (
                <div key={i.key} className="line item">
                  <span>{i.name}{o ? ` (${o})` : ""} <em>×{toFa(i.qty)}</em></span>
                  <b>{num(i.price * i.qty)}</b>
                </div>
              );
            })}
          </div>
          <CouponBox c={coupon} />
          <div className="line"><span>جمع کالاها</span><b>{num(subtotal)}</b></div>
          {discount > 0 && <div className="line green"><span>تخفیف</span><b>−{num(discount)}</b></div>}
          {clubOff > 0 && club && <div className="line green"><span>تخفیف کلاب ({club.name})</span><b>−{num(clubOff)}</b></div>}
          <div className="line"><span>ارسال ({shipping.label})</span><b>{shipping.cost > 0 ? num(shipping.cost) : shipping.id === "courier" ? "هنگام تحویل" : "پس‌کرایه"}</b></div>
          <div className="line total"><span>قابل پرداخت</span><Price n={total} strong /></div>
          {shipping.payOnDelivery && <p className="note">{shipping.id === "courier" ? "کرایه‌ی پیک جدا از مبلغ بالا است و هنگام تحویل بسته به پیک پرداخت می‌شود." : "کرایه‌ی تیپاکس جدا از مبلغ بالا است و هنگام تحویل بسته پرداخت می‌شود."}</p>}
          {err && <p className="v-msg bad" role="alert">{err}</p>}
          <button className="v-btn vc-btn block" disabled={pending}>{pending ? "در حال ثبت…" : "پرداخت و ثبت نهایی"}</button>
          <div className="vc-policy">
            <b>لغو، مرجوعی و تعویض</b>
            <ul>
              <li>{NO_CANCEL_TEXT}</li>
              <li>{RETURN_SHORT_TEXT}</li>
            </ul>
          </div>
          <p className="terms">با ثبت سفارش، <Link href="/terms">قوانین</Link> را می‌پذیرید.</p>
        </aside>
      </form>
    </>
  );
}
