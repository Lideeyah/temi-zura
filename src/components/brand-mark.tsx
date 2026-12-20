/** Tèmi mark: a geometric T in a rounded square, with a short flattened grave accent at the upper right. */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      role="img"
      aria-label="Tèmi"
    >
      <rect x="1" y="1" width="30" height="30" rx="8" className="fill-ink" />
      <rect x="7.5" y="11" width="13" height="3" rx="0.6" className="fill-surface" />
      <rect x="12.25" y="11" width="3.5" height="13" rx="0.6" className="fill-surface" />
      <path d="M20.6 6.4 L25.6 8.6" strokeWidth="2.4" strokeLinecap="round" className="stroke-surface" fill="none" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark />
      <span className="text-[17px] font-semibold tracking-tight text-ink">Tèmi</span>
    </span>
  );
}
