import type { ReactNode } from "react";

/** The framing box, as fractions of the frame. For plates it is exactly the region the reader crops. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The one dark surface in Tèmi: a 4/3 camera frame on ink under an SVG
 * reticle. Crosshairs and a dashed framing rectangle pulse while capture is
 * live. For movable hardware an ochre box marks where the serial plate goes.
 */
export function Viewfinder({
  children,
  live,
  plateBox,
  caption,
  overlay,
}: {
  children: ReactNode;
  live: boolean;
  plateBox?: Rect;
  caption?: ReactNode;
  overlay?: ReactNode;
}) {
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-control bg-ink">
      {children}
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden>
        <g className={live ? "reticle-pulse" : undefined} stroke="white" fill="none" vectorEffect="non-scaling-stroke">
          <line x1="200" y1="0" x2="200" y2="300" strokeOpacity="0.28" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1="150" x2="400" y2="150" strokeOpacity="0.28" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
          <rect x="24" y="18" width="352" height="264" strokeOpacity="0.5" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
        </g>
        {plateBox ? (
          <g>
            <rect
              x={plateBox.x * 400}
              y={plateBox.y * 300}
              width={plateBox.w * 400}
              height={plateBox.h * 300}
              className="stroke-ochre"
              strokeWidth="1.5"
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
            {/* The one documented raw-colour exception: ochre lightened for legibility against video. */}
            <text
              x={plateBox.x * 400}
              y={plateBox.y * 300 - 6}
              className="fill-reticle-label"
              style={{ fontSize: 9, letterSpacing: "0.12em", fontFamily: "var(--font-mono)" }}
            >
              ALIGN SERIAL PLATE HERE
            </text>
          </g>
        ) : null}
      </svg>
      {caption ? (
        <span className="tabular absolute top-2.5 left-2.5 rounded-chip bg-ink/70 px-1.5 py-[2px] text-[10px] tracking-[0.06em] text-paper uppercase">
          {caption}
        </span>
      ) : null}
      {overlay}
    </div>
  );
}
