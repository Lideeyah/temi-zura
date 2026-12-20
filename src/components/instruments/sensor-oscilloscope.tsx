"use client";

import { useEffect, useRef } from "react";
import { MIN_JITTER_VARIANCE, JITTER_SCALE, SWEEP_DURATION_MS } from "@/lib/constants";
import { sigma } from "@/lib/sweep";

/** Half-height of the trace window around the running mean, in m/s². */
const SPAN = 2.4;
/** Samples across the window at a nominal 60 Hz, matching the sweep window exactly. */
const WINDOW = Math.round((SWEEP_DURATION_MS / 1000) * 60);
const FLOOR = MIN_JITTER_VARIANCE / JITTER_SCALE;

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Accelerometer gravity magnitude across the 3-second sweep window. A phone
 * resting on a table draws a visibly flat line: the operator can see, in a
 * second, that the app is reading real hardware and not a loop.
 */
export function SensorOscilloscope({
  samples,
  live,
  version,
  label,
}: {
  /** Read on every frame while live; append to it as samples arrive. */
  samples: { current: number[] };
  live: boolean;
  /** Bump to redraw when not live. */
  version: number;
  label: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Graticule.
      ctx.strokeStyle = token("--color-hairline");
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 6; i++) {
        const x = Math.round((w * i) / 6) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let i = 1; i < 4; i++) {
        const y = Math.round((h * i) / 4) + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      const data = samples.current.slice(-WINDOW);
      const s = sigma(data);
      const mean = data.length ? data.reduce((a, b) => a + b, 0) / data.length : 9.81;
      const y = (v: number) => h / 2 - ((v - mean) / SPAN) * (h / 2);
      const still = s < FLOOR;

      // The sub-threshold band: anything inside it is a device nobody is holding.
      ctx.fillStyle = token("--color-rust");
      ctx.globalAlpha = still ? 0.14 : 0.06;
      const band = Math.max(1, (FLOOR / SPAN) * (h / 2));
      ctx.fillRect(0, h / 2 - band, w, band * 2);
      ctx.globalAlpha = 1;

      ctx.strokeStyle = token(still ? "--color-rust" : "--color-moss");
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (data.length < 2) {
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
      } else {
        data.forEach((v, i) => {
          const px = (i / (WINDOW - 1)) * w;
          if (i === 0) ctx.moveTo(px, y(v));
          else ctx.lineTo(px, y(v));
        });
      }
      ctx.stroke();

      if (readoutRef.current) {
        readoutRef.current.textContent = data.length ? `σ ${s.toFixed(4)} · n ${data.length}` : "σ 0.0000 · no events";
        readoutRef.current.dataset.still = String(still);
      }
      if (live) raf = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, [samples, live, version]);

  return (
    <div className="rounded-control border border-hairline bg-card">
      <div className="flex items-baseline justify-between gap-3 border-b border-hairline px-3 py-1.5">
        <span className="eyebrow">{label}</span>
        <span ref={readoutRef} className="tabular text-[10.5px] text-slate-strong data-[still=true]:text-rust" />
      </div>
      <canvas ref={canvasRef} className="block h-20 w-full" aria-label={`${label}: accelerometer magnitude over the ${SWEEP_DURATION_MS / 1000}-second sweep`} role="img" />
      <div className="flex justify-between px-3 pb-1.5 text-[9.5px] text-slate-soft">
        <span className="tabular">0 s</span>
        <span className="tabular">±{SPAN} m/s² · floor σ {FLOOR.toFixed(2)}</span>
        <span className="tabular">{SWEEP_DURATION_MS / 1000} s</span>
      </div>
    </div>
  );
}
