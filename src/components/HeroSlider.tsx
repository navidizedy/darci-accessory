"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconChevron } from "./Icons";

type Slide = { id: number; image: string; mobileImage: string; alt: string; link: string };

export function HeroSlider({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const x0 = useRef<number | null>(null);
  const n = slides.length;
  const go = (k: number) => setI(((k % n) + n) % n);

  useEffect(() => {
    if (n < 2 || hold || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((v) => (v + 1) % n), 6000);
    return () => clearInterval(t);
  }, [n, hold]);

  if (!n) return null;
  return (
    <div
      className="v-slider"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX; setHold(true); }}
      onTouchEnd={(e) => {
        if (x0.current !== null) {
          const dx = e.changedTouches[0].clientX - x0.current;
          if (Math.abs(dx) > 45) go(i + (dx > 0 ? -1 : 1));
        }
        x0.current = null; setHold(false);
      }}
    >
      <div className="v-slides" style={{ transform: `translateX(${-i * 100}%)` }}>
        {slides.map((s, k) => {
          const img = (
            <picture>
              {s.mobileImage && <source media="(max-width:760px)" srcSet={s.mobileImage} />}
              <img src={s.image} alt={s.alt} loading={k === 0 ? "eager" : "lazy"} fetchPriority={k === 0 ? "high" : "auto"} className="d" style={{ display: "block" }} />
            </picture>
          );
          return (
            <div className="v-slide" key={s.id} aria-hidden={k !== i}>
              {s.link ? <Link href={s.link} tabIndex={k === i ? 0 : -1}>{img}</Link> : img}
            </div>
          );
        })}
      </div>
      {n > 1 && (
        <>
          <button className="v-snav p" onClick={() => go(i - 1)} aria-label="قبلی"><IconChevron width={18} height={18} style={{ transform: "rotate(-90deg)" }} /></button>
          <button className="v-snav n" onClick={() => go(i + 1)} aria-label="بعدی"><IconChevron width={18} height={18} style={{ transform: "rotate(90deg)" }} /></button>
          <div className="v-dots">
            {slides.map((s, k) => <button key={s.id} aria-label={`اسلاید ${k + 1}`} aria-current={k === i} onClick={() => go(k)} />)}
          </div>
        </>
      )}
    </div>
  );
}
