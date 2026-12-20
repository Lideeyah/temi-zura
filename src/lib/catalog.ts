import { nairaToKobo } from "./format";
import type { ReserveCategory } from "./settlement";

/** Simulator bounds, in whole naira. */
export const SIMULATOR_VALUE = { min: 100_000, max: 3_500_000, step: 25_000, initial: 1_200_000 } as const;
export const SIMULATOR_HORIZON = { min: 1, max: 24, initial: 12 } as const;

export interface AssetPreset {
  id: string;
  label: string;
  /** Replacement value, kobo. */
  value: number;
  category: ReserveCategory;
}

export const ASSET_PRESETS: readonly AssetPreset[] = [
  { id: "generator", label: "Sumec 5kVA generator", value: nairaToKobo(3_500_000), category: "movable" },
  { id: "sewing", label: "Industrial sewing machine", value: nairaToKobo(1_200_000), category: "movable" },
  { id: "compressor", label: "Cold-room compressor", value: nairaToKobo(2_400_000), category: "movable" },
];

export const CATEGORY_COPY: Record<ReserveCategory, { title: string; reason: string }> = {
  movable: {
    title: "Movable machinery",
    reason: "Machinery tends to fail outright and be replaced whole.",
  },
  property: {
    title: "Fixed property",
    reason: "Damage to a shop is usually partial.",
  },
};
