/**
 * Every economic rule in Tèmi lives here. UI code imports these names and never
 * writes the numbers inline, so a change here is a change everywhere.
 *
 * Basis points: 10,000 bps = 100%.
 */

export const BPS_DENOMINATOR = 10_000;

/** 85% of every deposit stays the merchant's own Tier 1 reserve. */
export const TIER1_SPLIT_BPS = 8500;

/** 1.50%, charged on the Tier 2 (mutual) draw only. */
export const PROTOCOL_SETTLEMENT_FEE_BPS = 150;

/** One claim draws at most 10% of the mutual pool. */
export const TIER2_DRAW_CAP_BPS = 1000;

/** Mutual draws at or below 1% of the pool settle instantly. */
export const INSTANT_TIER2_CAP_BPS = 100;

/** Cumulative mutual draws are capped at 3x the merchant's lifetime deposits. */
export const LIFETIME_DEPOSIT_MULTIPLE = 3;

/** Handheld tremor floor: sigma >= 0.01, scaled x10000. */
export const MIN_JITTER_VARIANCE = 100;

/** Motion parallax floor, out of 1000. */
export const MIN_PARALLAX_SCORE = 850;

/** Reserve target for movable machinery: 30% of declared value. */
export const TARGET_RESERVE_MOVABLE_BPS = 3000;

/** Reserve target for fixed commercial property: 20% of declared value. */
export const TARGET_RESERVE_PROPERTY_BPS = 2000;

/** Withdrawing Tier 1 is free under every condition. There is no other value. */
export const TIER1_WITHDRAWAL_FEE_BPS = 0;

/** Scale applied to sigma so the tremor gate compares integers. */
export const JITTER_SCALE = 10_000;

/** Parallax scores are out of this many points. */
export const PARALLAX_SCALE = 1000;

/** Length of the spatial sweep. */
export const SWEEP_DURATION_MS = 3000;

/** H3 resolution used to bind a shop to the ground. */
export const H3_RESOLUTION = 10;

/** A location fix worse than this is refused. */
export const MAX_FIX_ACCURACY_M = 100;

/** Average area of an H3 resolution-10 cell, square metres. */
export const H3_RES10_CELL_AREA_M2 = 12_291;

/** Kobo per naira. Naira is carried internally as integer kobo. */
export const KOBO_PER_NAIRA = 100;

/** Seeded size of the mutual pool, in kobo (₦48,200,000). */
export const SEED_POOL_KOBO = 48_200_000 * KOBO_PER_NAIRA;
