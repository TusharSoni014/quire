"use client";

import { useEffect, useRef } from "react";

/** How far down the window the needle stays while the page moves under it. */
const NEEDLE_AT = 0.62;

/**
 * The thread that sews the page together. It is drawn down to the needle as the
 * reader scrolls, and the needle rests where the thread ends. Without
 * JavaScript, or with reduced motion, it is simply sewn.
 */
export function Seam() {
  const seam = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = seam.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    const draw = () => {
      frame = 0;
      const { top, height } = element.getBoundingClientRect();
      const sewn = Math.min(Math.max(window.innerHeight * NEEDLE_AT - top, 0), height);
      element.style.setProperty("--sewn", `${sewn}px`);
      element.dataset.sewing = String(sewn > 0);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div ref={seam} aria-hidden="true" className="seam">
      <svg className="seam-thread" width="4">
        <line x1="2" y1="4" x2="2" y2="100%" stroke="var(--thread)" strokeWidth="4" strokeLinecap="round" strokeDasharray="20 20" />
      </svg>
      <svg className="seam-needle" width="14" height="74" viewBox="0 -1 14 75">
        <path d="M7 72C4.6 52 3 24 3 9a4 4 0 0 1 8 0c0 15-1.6 43-4 63Z" fill="var(--foreground)" stroke="var(--background)" strokeWidth="1.5" />
        <path d="M7 7v8" stroke="var(--thread)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}
