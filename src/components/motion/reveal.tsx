"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Phase = "static" | "waiting" | "in";

/**
 * Holds content that starts below the fold until it scrolls into view, then
 * lets it rise in. Content already on screen at load is left alone, so
 * nothing visible ever blinks out and back.
 */
export function Reveal({
  children,
  index = 0,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  index?: number;
  className?: string;
  as?: "div" | "li" | "section";
}) {
  const ref = useRef<HTMLElement>(null);
  const [phase, setPhase] = useState<Phase>("static");

  // Before the first paint: decide whether this starts out of view.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top > window.innerHeight * 0.92) setPhase("waiting");
  }, []);

  useEffect(() => {
    if (phase !== "waiting" || !ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPhase("in");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [phase]);

  const motion = phase === "waiting" ? "reveal-wait" : phase === "in" ? "reveal-in" : "";
  return (
    <Tag
      ref={ref as never}
      className={[className, motion].filter(Boolean).join(" ") || undefined}
      style={{ "--i": index } as CSSProperties}
    >
      {children}
    </Tag>
  );
}
