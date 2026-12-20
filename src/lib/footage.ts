/**
 * Deterministic test footage for the sweep engine. A scene is rendered as two
 * textured layers: a far layer in the top half and a near layer in the bottom
 * half. Panning a real camera across a real room moves the near layer faster.
 * A photograph or a screen moves as one plane.
 *
 * This footage is used by the test suite, by the browser test's fake camera, by
 * the labelled evaluator replay, and as a labelled fallback when a device has no
 * camera at all.
 */

import type { GreyFrame } from "./sweep";

export const FOOTAGE_WIDTH = 160;
export const FOOTAGE_HEIGHT = 120;
export const FOOTAGE_FPS = 15;
export const FOOTAGE_FRAMES = 45; // three seconds

export type SceneKind = "depth" | "flat" | "blank" | "static";

export interface SceneSpec {
  kind: SceneKind;
  /** Pixels per frame for the far layer (and the whole plane when flat). */
  farSpeed: number;
  /** Pixels per frame for the near layer. */
  nearSpeed: number;
}

export const SCENES: Record<SceneKind, SceneSpec> = {
  depth: { kind: "depth", farSpeed: 3.2, nearSpeed: 6.8 },
  flat: { kind: "flat", farSpeed: 4.6, nearSpeed: 4.6 },
  blank: { kind: "blank", farSpeed: 0, nearSpeed: 0 },
  static: { kind: "static", farSpeed: 0, nearSpeed: 0 },
};

function hash(n: number, seed: number): number {
  let x = Math.imul(n ^ seed, 0x27d4eb2d);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x ^= x >>> 13;
  return ((x >>> 0) % 1000) / 1000;
}

/** Smooth 1D value noise: a texture that has structure at many scales. */
function texture(x: number, seed: number): number {
  let total = 0;
  let amplitude = 1;
  let scale = 9;
  let norm = 0;
  for (let octave = 0; octave < 3; octave++) {
    const p = x / scale;
    const i = Math.floor(p);
    const f = p - i;
    const t = f * f * (3 - 2 * f);
    total += amplitude * (hash(i, seed + octave) * (1 - t) + hash(i + 1, seed + octave) * t);
    norm += amplitude;
    amplitude *= 0.5;
    scale /= 2.2;
  }
  return total / norm;
}

/** Render one frame of a scene at time index t. */
export function renderFrame(spec: SceneSpec, t: number, width = FOOTAGE_WIDTH, height = FOOTAGE_HEIGHT): GreyFrame {
  const data = new Uint8ClampedArray(width * height);
  if (spec.kind === "blank") {
    data.fill(128);
    return { width, height, data };
  }
  const half = Math.floor(height / 2);
  const farOffset = spec.farSpeed * t;
  const nearOffset = spec.nearSpeed * t;
  const farRow = new Float64Array(width);
  const nearRow = new Float64Array(width);
  for (let x = 0; x < width; x++) {
    farRow[x] = texture(x + farOffset + 500, 11);
    nearRow[x] = texture(x + nearOffset + 900, spec.kind === "flat" ? 11 : 23);
  }
  for (let y = 0; y < height; y++) {
    const row = y < half ? farRow : nearRow;
    const shade = y < half ? 0.85 + 0.15 * (y / half) : 1;
    for (let x = 0; x < width; x++) {
      data[y * width + x] = Math.round(40 + 180 * row[x] * shade);
    }
  }
  return { width, height, data };
}

export function renderScene(kind: SceneKind, frames = FOOTAGE_FRAMES): GreyFrame[] {
  const spec = SCENES[kind];
  return Array.from({ length: frames }, (_, t) => renderFrame(spec, t));
}

/**
 * A synthetic handheld motion trace, computed from sine curves. It is not a
 * recording of any device. Acceleration magnitudes have sigma ≈ 0.2757 m/s².
 */
export function syntheticHandheldTrace(samples = 180): { accel: number[]; rotationRates: { rate: number; dtMs: number }[] } {
  const accel: number[] = [];
  const rotationRates: { rate: number; dtMs: number }[] = [];
  for (let i = 0; i < samples; i++) {
    const phase = (i / samples) * Math.PI * 2;
    accel.push(9.81 + 0.3899 * Math.sin(phase * 7));
    rotationRates.push({ rate: 3.6 + 1.2 * Math.sin(phase * 3), dtMs: 1000 / 60 });
  }
  return { accel, rotationRates };
}
