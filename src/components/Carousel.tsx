"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { IconChevron } from "./Icons";

function useTrack() {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const sync = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const x = Math.abs(el.scrollLeft);
    const max = el.scrollWidth - el.clientWidth;
    setEdge({ start: x < 6, end: x > max - 6 });
  }, []);
  useEffect(() => {
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [sync]);
  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    // RTL: scrollLeft منفی است؛ جهت «بعدی» به سمت چپ است
    el.scrollBy({ left: -dir * el.clientWidth * 0.85, behavior: "smooth" });
  };
  return { ref, edge, sync, go };
}

function Arrows({ edge, go }: { edge: { start: boolean; end: boolean }; go: (d: 1 | -1) => void }) {
  return (
    <span className="v-navs">
      <button type="button" className="v-nbtn" disabled={edge.start} onClick={() => go(-1)} aria-label="قبلی">
        <IconChevron width={16} height={16} style={{ transform: "rotate(-90deg)" }} />
      </button>
      <button type="button" className="v-nbtn" disabled={edge.end} onClick={() => go(1)} aria-label="بعدی">
        <IconChevron width={16} height={16} style={{ transform: "rotate(90deg)" }} />
      </button>
    </span>
  );
}

/** کروسل ساده (برای صفحهٔ محصول و …) */
export function Carousel({ children, className = "" }: { children: ReactNode; className?: string }) {
  const { ref, edge, sync, go } = useTrack();
  return (
    <div className={`v-car ${className}`}>
      <div className="v-nav-top"><Arrows edge={edge} go={go} /></div>
      <div className="v-track" ref={ref} onScroll={sync}>{children}</div>
    </div>
  );
}

/** بخش صفحهٔ اصلی: تیتر + دکمه‌های <  > + «دیدن همه» + کروسل */
export function CarouselSection({
  title, eyebrow, href, more = "دیدن همه", children, className = "", id,
}: { title: string; eyebrow?: string; href?: string; more?: string; children: ReactNode; className?: string; id?: string }) {
  const { ref, edge, sync, go } = useTrack();
  return (
    <section className="v-wrap v-section" id={id} aria-label={title}>
      <div className="v-head">
        <div>{eyebrow && <span className="v-eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>
        <div className="v-head-act">
          <Arrows edge={edge} go={go} />
          {href && <Link href={href} className="v-more">{more}</Link>}
        </div>
      </div>
      <div className={`v-car ${className}`}>
        <div className="v-track" ref={ref} onScroll={sync}>{children}</div>
      </div>
    </section>
  );
}
