"use client";

import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/format";

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * A money figure that runs to its value instead of snapping. Integer kobo
 * throughout; tabular figures keep it from shifting sideways while it moves.
 */
export function CountUpMoney({
  kobo,
  fromZero = false,
  duration = 650,
  className,
  testId,
}: {
  kobo: number;
  fromZero?: boolean;
  duration?: number;
  className?: string;
  testId?: string;
}) {
  const [shown, setShown] = useState(fromZero ? 0 : kobo);
  const current = useRef(shown);

  useEffect(() => {
    const from = current.current;
    if (from === kobo) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = kobo;
      setShown(kobo);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const value = t >= 1 ? kobo : Math.round(from + (kobo - from) * easeOut(t));
      current.current = value;
      setShown(value);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [kobo, duration]);

  return (
    <span className={["tabular", className].filter(Boolean).join(" ")} data-testid={testId}>
      {formatMoney(shown)}
    </span>
  );
}
