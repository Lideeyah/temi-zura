/**
 * The three-second spatial sweep. Pure functions only: the browser layer feeds
 * in accelerometer magnitudes, rotation rates and downscaled greyscale frames,
 * and these decide the verdicts.
 *
 * Gate 1, handheld tremor: sigma of acceleration magnitude, scaled x10000, must
 * reach MIN_JITTER_VARIANCE. A device nobody is holding is refused. No upper bound.
 *
 * Gate 2, motion parallax: each frame quadrant is reduced to a column-luminance
 * profile and cross-correlated against the previous frame, with sub-pixel
 * parabolic refinement. In a real three-dimensional scene near objects sweep
 * faster than far ones, so the quadrants disagree; a flat screen or photograph
 * moves as one and they agree.
 *   structural = spread / (spread + 0.45)
 *   motion     = min(1, meanPan / 4)
 *   gyro       = min(1, rotation / 8)
 *   score      = 1000 x (0.55 structural + 0.25 motion + 0.20 gyro)
 */

import { JITTER_SCALE, MIN_JITTER_VARIANCE, MIN_PARALLAX_SCORE, PARALLAX_SCALE } from "./constants";

export const PARALLAX_WEIGHTS = { structural: 0.55, motion: 0.25, gyro: 0.2 } as const;
export const STRUCTURAL_HALF_POINT = 0.45;
/** Mean pan, pixels per frame at analysis resolution, that saturates the motion term. */
export const MOTION_SATURATION = 4;
/** Integrated rotation, degrees, that saturates the gyro term. */
export const GYRO_SATURATION_DEG = 8;
/** Largest per-frame shift searched, pixels at analysis resolution. */
export const MAX_SHIFT = 12;

export type GateVerdict = { pass: true; value: number; threshold: number } | { pass: false; value: number; threshold: number; error: string };

/** Population standard deviation. */
export function sigma(samples: readonly number[]): number {
  if (samples.length < 2) return 0;
  let mean = 0;
  for (const s of samples) mean += s;
  mean /= samples.length;
  let sq = 0;
  for (const s of samples) sq += (s - mean) * (s - mean);
  return Math.sqrt(sq / samples.length);
}

/** Tremor score: sigma of acceleration magnitude, x10000, rounded. */
export function jitterScore(magnitudes: readonly number[]): number {
  return Math.round(sigma(magnitudes) * JITTER_SCALE);
}

export function tremorGate(score: number): GateVerdict {
  if (score >= MIN_JITTER_VARIANCE) return { pass: true, value: score, threshold: MIN_JITTER_VARIANCE };
  return {
    pass: false,
    value: score,
    threshold: MIN_JITTER_VARIANCE,
    error: `TremorAttestationFailed(${score}, ${MIN_JITTER_VARIANCE})`,
  };
}

export interface ParallaxInputs {
  /** Disparity spread between quadrants, pixels per frame. */
  spread: number;
  /** Mean absolute pan across quadrants, pixels per frame. */
  meanPan: number;
  /** Integrated rotation over the sweep, degrees. */
  rotation: number;
}

export interface ParallaxComponents {
  structural: number;
  motion: number;
  gyro: number;
  score: number;
}

export function parallaxComponents({ spread, meanPan, rotation }: ParallaxInputs): ParallaxComponents {
  const structural = spread <= 0 ? 0 : spread / (spread + STRUCTURAL_HALF_POINT);
  const motion = Math.min(1, Math.max(0, meanPan) / MOTION_SATURATION);
  const gyro = Math.min(1, Math.max(0, rotation) / GYRO_SATURATION_DEG);
  const score = Math.round(
    PARALLAX_SCALE *
      (PARALLAX_WEIGHTS.structural * structural + PARALLAX_WEIGHTS.motion * motion + PARALLAX_WEIGHTS.gyro * gyro),
  );
  return { structural, motion, gyro, score };
}

export function parallaxScore(inputs: ParallaxInputs): number {
  return parallaxComponents(inputs).score;
}

export function parallaxGate(score: number): GateVerdict {
  if (score >= MIN_PARALLAX_SCORE) return { pass: true, value: score, threshold: MIN_PARALLAX_SCORE };
  return {
    pass: false,
    value: score,
    threshold: MIN_PARALLAX_SCORE,
    error: `ParallaxAttestationFailed(${score}, ${MIN_PARALLAX_SCORE})`,
  };
}

/** A greyscale frame, row-major, one byte per pixel. */
export interface GreyFrame {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

/** Mean luminance of each column inside a rectangle, mean-centred. */
export function columnProfile(frame: GreyFrame, x0: number, x1: number, y0: number, y1: number): Float64Array {
  const out = new Float64Array(x1 - x0);
  const rows = y1 - y0;
  for (let x = x0; x < x1; x++) {
    let sum = 0;
    for (let y = y0; y < y1; y++) sum += frame.data[y * frame.width + x];
    out[x - x0] = sum / rows;
  }
  let mean = 0;
  for (const v of out) mean += v;
  mean /= out.length || 1;
  for (let i = 0; i < out.length; i++) out[i] -= mean;
  return out;
}

/** Normalised cross-correlation of b against a at a given integer shift. */
function correlationAt(a: Float64Array, b: Float64Array, shift: number): number {
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    const j = i + shift;
    if (j < 0 || j >= b.length) continue;
    num += a[i] * b[j];
    da += a[i] * a[i];
    db += b[j] * b[j];
  }
  if (da === 0 || db === 0) return 0;
  return num / Math.sqrt(da * db);
}

export interface ShiftEstimate {
  /** Sub-pixel shift of b relative to a, pixels. */
  shift: number;
  /** Peak correlation, -1 to 1. */
  confidence: number;
}

/** Best integer shift by cross-correlation, refined to sub-pixel with a parabola through the peak. */
export function estimateShift(a: Float64Array, b: Float64Array, maxShift = MAX_SHIFT): ShiftEstimate {
  let best = 0;
  let bestValue = -Infinity;
  const values = new Map<number, number>();
  for (let s = -maxShift; s <= maxShift; s++) {
    const v = correlationAt(a, b, s);
    values.set(s, v);
    if (v > bestValue) {
      bestValue = v;
      best = s;
    }
  }
  let refined = best;
  const left = values.get(best - 1);
  const right = values.get(best + 1);
  if (left !== undefined && right !== undefined) {
    const denom = left - 2 * bestValue + right;
    if (denom < 0) refined = best + (left - right) / (2 * denom);
  }
  return { shift: refined, confidence: Number.isFinite(bestValue) ? bestValue : 0 };
}

export interface FrameAnalysis {
  /** Mean absolute shift of each quadrant, pixels per frame: TL, TR, BL, BR. */
  quadrantPan: [number, number, number, number];
  spread: number;
  meanPan: number;
  pairs: number;
}

/** Minimum correlation for a frame pair to count; blank or noisy frames carry no structure. */
const MIN_CONFIDENCE = 0.5;

/**
 * Per-quadrant motion across a frame sequence. Blank frames have no texture, so
 * their correlation never clears MIN_CONFIDENCE and they contribute no motion.
 */
export function analyseFrames(frames: readonly GreyFrame[]): FrameAnalysis {
  const totals: [number, number, number, number] = [0, 0, 0, 0];
  let pairs = 0;
  for (let f = 1; f < frames.length; f++) {
    const prev = frames[f - 1];
    const curr = frames[f];
    const { width: w, height: h } = curr;
    const halfW = Math.floor(w / 2);
    const halfH = Math.floor(h / 2);
    const quads: Array<[number, number, number, number]> = [
      [0, halfW, 0, halfH],
      [halfW, w, 0, halfH],
      [0, halfW, halfH, h],
      [halfW, w, halfH, h],
    ];
    const shifts = quads.map(([x0, x1, y0, y1]) =>
      estimateShift(columnProfile(prev, x0, x1, y0, y1), columnProfile(curr, x0, x1, y0, y1)),
    );
    if (shifts.some((s) => s.confidence < MIN_CONFIDENCE)) continue;
    pairs++;
    shifts.forEach((s, i) => {
      totals[i] += Math.abs(s.shift);
    });
  }
  const quadrantPan = totals.map((t) => (pairs ? t / pairs : 0)) as [number, number, number, number];
  const spread = Math.max(...quadrantPan) - Math.min(...quadrantPan);
  const meanPan = quadrantPan.reduce((a, b) => a + b, 0) / 4;
  return { quadrantPan, spread, meanPan, pairs };
}

/** Integrate |rotation rate| (deg/s) over sample intervals (ms) into degrees. */
export function integrateRotation(samples: readonly { rate: number; dtMs: number }[]): number {
  let total = 0;
  for (const { rate, dtMs } of samples) total += Math.abs(rate) * (dtMs / 1000);
  return total;
}

export interface SweepTelemetry {
  /** Acceleration magnitudes, m/s². Empty when the device has no accelerometer. */
  accelMagnitudes: number[];
  /** Integrated rotation, degrees. 0 when the device has no gyroscope. */
  rotationDeg: number;
  frames: FrameAnalysis;
}

export interface SweepVerdict {
  tremor: GateVerdict;
  parallax: GateVerdict;
  components: ParallaxComponents;
  inputs: ParallaxInputs;
  jitter: number;
  pass: boolean;
}

export function evaluateSweep(t: SweepTelemetry): SweepVerdict {
  const jitter = jitterScore(t.accelMagnitudes);
  const inputs: ParallaxInputs = { spread: t.frames.spread, meanPan: t.frames.meanPan, rotation: t.rotationDeg };
  const components = parallaxComponents(inputs);
  const tremor = tremorGate(jitter);
  const parallax = parallaxGate(components.score);
  return { tremor, parallax, components, inputs, jitter, pass: tremor.pass && parallax.pass };
}

/**
 * Reference readings. Each reproduces its stated score from component inputs and
 * is used by the test suite and the evaluator console.
 */
export const REFERENCE_PARALLAX: readonly { name: string; inputs: ParallaxInputs; score: number; pass: boolean }[] = [
  { name: "Real 3D scene, handheld", inputs: { spread: 2.3, meanPan: 5.2, rotation: 9.4 }, score: 910, pass: true },
  { name: "Real 3D scene, handheld, slower", inputs: { spread: 2.05, meanPan: 4.6, rotation: 8.8 }, score: 901, pass: true },
  { name: "Laptop without gyroscope", inputs: { spread: 1_000_000, meanPan: 6, rotation: 0 }, score: 800, pass: false },
  { name: "Flat screen or photograph", inputs: { spread: 0.0045, meanPan: 4.4, rotation: 8.6 }, score: 455, pass: false },
  { name: "Replayed video", inputs: { spread: 0, meanPan: 2, rotation: 5.4 }, score: 260, pass: false },
  { name: "Blank frames", inputs: { spread: 0, meanPan: 0, rotation: 8.2 }, score: 200, pass: false },
  { name: "Static camera", inputs: { spread: 0, meanPan: 0.08, rotation: 0.16 }, score: 9, pass: false },
];

export const REFERENCE_TREMOR: readonly { name: string; sigma: number; score: number; pass: boolean }[] = [
  { name: "Resting on a surface", sigma: 0.00141, score: 14, pass: false },
  { name: "Synthetic handheld trace", sigma: 0.27571, score: 2757, pass: true },
];

/**
 * Shown, word for word, under the sweep, in the console, on the receipt and in
 * the ledger whenever the evaluator replay is used. It names both substitutes.
 */
export const REPLAY_DISCLOSURE =
  "Replayed, not measured. A synthetic handheld trace replaced this device's motion sensors, and bundled sample footage replaced its camera frames. This device reported no motion sensors, so a real claim from it is refused.";

/** Shown wherever bundled footage stands in for a camera the device does not have. */
export const FOOTAGE_DISCLOSURE = "Camera frames came from bundled footage, not this device's camera.";
