import type { CSSProperties } from "react";

/** Inline style for a staggered .enter: the nth item arrives n × 70 ms later. */
export function stagger(i: number): CSSProperties {
  return { "--i": i } as CSSProperties;
}
