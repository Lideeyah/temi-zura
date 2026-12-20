/** Tèmi mark: a geometric T in a square of 4px radius, with a short flattened grave accent at the upper right. */
export function BrandMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="4.5" className="fill-ink" />
      <rect x="7.5" y="11" width="13" height="3" className="fill-paper" />
      <rect x="12.25" y="11" width="3.5" height="13" className="fill-paper" />
      <path d="M20.6 6.4 L25.6 8.6" strokeWidth="2.4" strokeLinecap="square" className="stroke-paper" fill="none" />
    </svg>
  );
}

/** The wordmark is always Tèmi, with the grave accent. Never render it as Temi. */
export function Wordmark({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <span className="flex items-center gap-2">
      <BrandMark size={size === "lg" ? 26 : 22} />
      <span className={size === "lg" ? "text-[24px] font-semibold tracking-[-0.035em]" : "text-[20px] font-semibold tracking-[-0.035em]"}>
        Tèmi
      </span>
    </span>
  );
}
