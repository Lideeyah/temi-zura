/**
 * The Tèmi mark: a coin cut along one chord. The ink segment is 85% of the
 * area, the reserve that stays yours; the moss sliver is exactly 15%, the share
 * pooled with everyone else. A paper gap keeps the two apart.
 */
export function BrandMark({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M22.81 4.92A13 13 0 1 0 22.81 27.08Z" className="fill-ink" transform="translate(-1 0)" />
      <path d="M24.41 6.08A13 13 0 0 1 24.41 25.92Z" className="fill-moss" transform="translate(1.5 0)" />
    </svg>
  );
}

/** The wordmark is always Tèmi, with the grave accent. Never render it as Temi. */
export function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <BrandMark />
      <span className="text-[19px] leading-none font-semibold tracking-[-0.035em]">Tèmi</span>
    </span>
  );
}
