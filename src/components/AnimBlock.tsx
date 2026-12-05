"use client";

import { useEffect, useRef } from "react";

/**
 * بلوک انیمیشن: دو تصویر (دست‌ها) با اسکرول از بیرونِ قاب (چپ و راست) وارد می‌شوند
 * و وسط صفحه سر جای خودشان می‌نشینند.
 */
export function AnimBlock({ title, images }: { title?: string; images: { src: string; alt: string }[] }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const block = root.current;
    if (!block || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = Array.from(block.querySelectorAll<HTMLElement>("[data-from]"));
    const state = els.map(() => ({ tx: 0 }));
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    const smooth = (t: number) => t * t * (3 - 2 * t);
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      const vw = document.documentElement.clientWidth;
      const r = block.getBoundingClientRect();
      const dist = Math.abs(r.top + r.height / 2 - vh / 2);
      const span = (vh + r.height) / 2;
      const p = smooth(clamp((1 - clamp(dist / span, 0, 1)) / 0.72, 0, 1));
      els.forEach((el, i) => {
        const box = el.getBoundingClientRect();
        const restL = box.left - state[i].tx;
        const restR = box.right - state[i].tx;
        const out = el.dataset.from === "left" ? -(restR + 32) : vw - restL + 32;
        const x = (1 - p) * out;
        state[i].tx = x;
        el.style.transform = Math.abs(x) < 0.5 ? "" : `translate3d(${x.toFixed(1)}px,0,0)`;
      });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    block.querySelectorAll("img").forEach((im) => { if (!im.complete) im.addEventListener("load", on, { once: true }); });
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div>
      {title && <div className="v-anim-title"><h2>{title}</h2></div>}
      <div className="v-anim" ref={root}>
        {images.slice(0, 2).map((im, i) => (
          <figure key={i} data-from={i === 0 ? "right" : "left"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.src} alt={im.alt} decoding="async" loading="lazy" />
          </figure>
        ))}
      </div>
    </div>
  );
}
