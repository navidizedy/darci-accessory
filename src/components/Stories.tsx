"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toFa } from "@/lib/format";

type Slide = { id: number; image: string; caption: string; link: string; likes: number };
type Group = { id: number; title: string; cover: string; slides: Slide[] };

const SEEN_KEY = "darci-stories";
const LIKE_KEY = "darci-story-likes";

export function Stories({ groups }: { groups: Group[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState<number[]>([]);
  const [liked, setLiked] = useState<number[]>([]);
  const [likes, setLikes] = useState<Record<number, number>>(() => Object.fromEntries(groups.flatMap((g) => g.slides.map((s) => [s.id, s.likes]))));
  const [burst, setBurst] = useState(0);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const g = open !== null ? groups[open] : null;

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try { setSeen(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]")); } catch {}
    try { setLiked(JSON.parse(localStorage.getItem(LIKE_KEY) || "[]")); } catch {}
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const close = useCallback(() => {
    if (open !== null) {
      const id = groups[open].id;
      setSeen((s) => {
        const nx = s.includes(id) ? s : [...s, id];
        try { localStorage.setItem(SEEN_KEY, JSON.stringify(nx)); } catch {}
        return nx;
      });
    }
    setOpen(null);
  }, [open, groups]);

  const next = useCallback(() => {
    if (open === null) return;
    if (idx < groups[open].slides.length - 1) setIdx(idx + 1);
    else if (open < groups.length - 1) {
      const id = groups[open].id;
      setSeen((s) => {
        const nx = s.includes(id) ? s : [...s, id];
        try { localStorage.setItem(SEEN_KEY, JSON.stringify(nx)); } catch {}
        return nx;
      });
      setOpen(open + 1); setIdx(0);
    } else close();
  }, [open, idx, groups, close]);
  const prev = useCallback(() => {
    if (open === null) return;
    if (idx > 0) setIdx(idx - 1);
    else if (open > 0) { setOpen(open - 1); setIdx(0); }
  }, [open, idx]);

  useEffect(() => {
    if (open === null || paused) return;
    timer.current = setTimeout(next, 5000);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [open, idx, paused, next]);

  useEffect(() => {
    if (open === null) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") next();
      if (e.key === "ArrowRight") prev();
    };
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [open, close, next, prev]);

  const slide = g?.slides[idx];

  const toggleLike = async (id: number) => {
    const on = !liked.includes(id);
    const nx = on ? [...liked, id] : liked.filter((x) => x !== id);
    setLiked(nx);
    try { localStorage.setItem(LIKE_KEY, JSON.stringify(nx)); } catch {}
    setLikes((l) => ({ ...l, [id]: Math.max(0, (l[id] ?? 0) + (on ? 1 : -1)) }));
    if (on) setBurst((b) => b + 1);
    try {
      const r = await fetch("/api/stories/like", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slideId: id, liked: on }) });
      if (r.ok) { const d = await r.json(); setLikes((l) => ({ ...l, [id]: d.likes })); }
    } catch {}
  };

  const share = async () => {
    const url = typeof window !== "undefined" ? window.location.origin + (slide?.link || "/") : "";
    try {
      if (navigator.share) { await navigator.share({ title: g?.title, url }); return; }
      await navigator.clipboard.writeText(url);
      setCopied(true); setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  if (!groups.length) return null;
  const isLiked = slide ? liked.includes(slide.id) : false;
  return (
    <>
      <div className="v-wrap">
        <div className="v-stories" role="list" aria-label="استوری‌ها">
          {groups.map((s, k) => (
            <button key={s.id} role="listitem" className={`v-story ${seen.includes(s.id) ? "seen" : ""}`} onClick={() => { setOpen(k); setIdx(0); setPaused(false); }} aria-label={`مشاهده استوری ${s.title}`}>
              <span className="ring">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.cover} alt="" loading="lazy" />
              </span>
              <span className="nm">{s.title}</span>
            </button>
          ))}
        </div>
      </div>
      {g && slide && (
        <div className={`v-sv ${paused ? "paused" : ""}`} role="dialog" aria-modal="true" aria-label={g.title} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          {open !== null && open > 0 && <button className="v-sv-nav p" onClick={prev} aria-label="گروه قبلی">›</button>}
          <div className="v-sv-box"
            onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="bg" src={slide.image} alt={slide.caption || g.title} draggable={false} onDoubleClick={() => { if (!isLiked) toggleLike(slide.id); else setBurst((b) => b + 1); }} />
            <div className="v-sv-shade" />
            <div className="v-sv-bars">
              {g.slides.map((_, k) => <i key={`${open}-${idx}-${k}`} className={k < idx ? "done" : k === idx ? "cur" : ""}><b /></i>)}
            </div>
            <div className="v-sv-top">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.cover} alt="" />
              <b>{g.title}</b>
              <button onClick={(e) => { e.stopPropagation(); setPaused((p) => !p); }} aria-label={paused ? "پخش" : "توقف"}>
                {paused ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg>
                )}
              </button>
              <button onClick={close} aria-label="بستن">×</button>
            </div>
            <button className="v-sv-zone l" onClick={next} aria-label="بعدی" />
            <button className="v-sv-zone r" onClick={prev} aria-label="قبلی" />
            {burst > 0 && <span key={burst} className="v-sv-burst" aria-hidden="true"><svg width="92" height="92" viewBox="0 0 24 24" fill="#fff"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.3 1.1 4 2.2h4C14.7 6.1 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21Z" transform="translate(0 -1)" /></svg></span>}
            <div className="v-sv-cap">
              {slide.caption && <p>{slide.caption}</p>}
              <div className="v-sv-act">
                {slide.link ? <Link href={slide.link} onClick={close} className="go">مشاهده</Link> : <span />}
                <span className="side">
                  <button className={`lk ${isLiked ? "on" : ""}`} onClick={(e) => { e.stopPropagation(); toggleLike(slide.id); }} aria-pressed={isLiked} aria-label={isLiked ? "برداشتن لایک" : "لایک"}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill={isLiked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"><path d="M12 20s-7-4.4-9-8.8C1.6 8 3.3 5 6.3 5c1.9 0 3.2 1 3.7 2h4c.5-1 1.8-2 3.7-2 3 0 4.7 3 3.3 6.2C19 15.6 12 20 12 20Z" /></svg>
                    {(likes[slide.id] ?? 0) > 0 && <small>{toFa(likes[slide.id] ?? 0)}</small>}
                  </button>
                  <button className="lk" onClick={(e) => { e.stopPropagation(); share(); }} aria-label="اشتراک‌گذاری">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 4 3 11l6 2.5L11.5 20 21 4Z" /><path d="m9 13.5 5-4" /></svg>
                  </button>
                </span>
              </div>
              {copied && <span className="v-sv-copied">لینک کپی شد</span>}
            </div>
          </div>
          {open !== null && open < groups.length - 1 && <button className="v-sv-nav n" onClick={next} aria-label="گروه بعدی">‹</button>}
        </div>
      )}
    </>
  );
}
