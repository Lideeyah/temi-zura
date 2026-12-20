import { describe, expect, it } from "vitest";
import { MIN_JITTER_VARIANCE, MIN_PARALLAX_SCORE } from "@/lib/constants";
import { syntheticHandheldTrace, renderScene } from "@/lib/footage";
import {
  REFERENCE_PARALLAX,
  REFERENCE_TREMOR,
  REPLAY_DISCLOSURE,
  analyseFrames,
  columnProfile,
  estimateShift,
  evaluateSweep,
  integrateRotation,
  jitterScore,
  parallaxComponents,
  parallaxGate,
  parallaxScore,
  tremorGate,
} from "@/lib/sweep";

describe("gate 1, handheld tremor", () => {
  it("refuses variance 14 and accepts variance 2757", () => {
    expect(tremorGate(14)).toEqual({
      pass: false,
      value: 14,
      threshold: MIN_JITTER_VARIANCE,
      error: "TremorAttestationFailed(14, 100)",
    });
    expect(tremorGate(2757).pass).toBe(true);
  });

  it("scales the reference sigmas to their stated scores", () => {
    for (const ref of REFERENCE_TREMOR) {
      expect(Math.round(ref.sigma * 10_000)).toBe(ref.score);
      expect(tremorGate(ref.score).pass).toBe(ref.pass);
    }
  });

  it("has a floor at sigma 0.01 and no upper bound", () => {
    expect(tremorGate(99).pass).toBe(false);
    expect(tremorGate(100).pass).toBe(true);
    expect(tremorGate(1_000_000).pass).toBe(true);
  });

  it("refuses a device with no accelerometer readings at all", () => {
    expect(jitterScore([])).toBe(0);
    expect(tremorGate(jitterScore([])).pass).toBe(false);
  });

  it("measures the synthetic handheld trace at 2757", () => {
    expect(jitterScore(syntheticHandheldTrace().accel)).toBe(2757);
  });
});

describe("gate 2, motion parallax", () => {
  it.each([
    [910, true],
    [901, true],
    [800, false],
    [455, false],
    [260, false],
    [200, false],
    [9, false],
  ])("score %i passes: %s", (score, pass) => {
    const verdict = parallaxGate(score);
    expect(verdict.pass).toBe(pass);
    if (!verdict.pass) expect(verdict.error).toBe(`ParallaxAttestationFailed(${score}, ${MIN_PARALLAX_SCORE})`);
  });

  it("the formula reproduces each reference score from its component inputs", () => {
    for (const ref of REFERENCE_PARALLAX) {
      const c = parallaxComponents(ref.inputs);
      const manual =
        1000 *
        (0.55 * (ref.inputs.spread / (ref.inputs.spread + 0.45)) +
          0.25 * Math.min(1, ref.inputs.meanPan / 4) +
          0.2 * Math.min(1, ref.inputs.rotation / 8));
      expect(c.score).toBe(Math.round(manual));
      expect(parallaxScore(ref.inputs)).toBe(ref.score);
      expect(parallaxGate(ref.score).pass).toBe(ref.pass);
    }
  });

  it("caps a device with no gyroscope at 800, below the threshold by construction", () => {
    const best = parallaxScore({ spread: Number.MAX_SAFE_INTEGER, meanPan: 1000, rotation: 0 });
    expect(best).toBeLessThanOrEqual(800);
    expect(parallaxGate(best).pass).toBe(false);
  });

  it("recovers a known shift to sub-pixel accuracy", () => {
    const frames = renderScene("flat", 2);
    const a = columnProfile(frames[0], 0, 160, 0, 120);
    const b = columnProfile(frames[1], 0, 160, 0, 120);
    expect(Math.abs(estimateShift(b, a).shift)).toBeCloseTo(4.6, 1);
  });

  it("separates a real depth scene from a flat plane, blank frames and a static camera", () => {
    const trace = syntheticHandheldTrace();
    const rotation = integrateRotation(trace.rotationRates);
    const verdict = (kind: "depth" | "flat" | "blank" | "static", sensors: boolean) =>
      evaluateSweep({
        accelMagnitudes: sensors ? trace.accel : [],
        rotationDeg: sensors ? rotation : 0,
        frames: analyseFrames(renderScene(kind)),
      });

    expect(verdict("depth", true).pass).toBe(true);
    expect(verdict("depth", true).parallax.value).toBeGreaterThanOrEqual(850);
    expect(verdict("depth", false).parallax.pass).toBe(false);
    expect(verdict("depth", false).tremor.pass).toBe(false);
    expect(verdict("flat", true).parallax.value).toBe(455);
    expect(verdict("flat", true).parallax.pass).toBe(false);
    expect(verdict("blank", true).parallax.value).toBe(200);
    expect(verdict("static", false).parallax.value).toBe(0);
  });
});

describe("the evaluator replay", () => {
  it("passes on its two substitutes alone: the synthetic trace and the bundled depth footage", () => {
    const trace = syntheticHandheldTrace();
    const verdict = evaluateSweep({
      accelMagnitudes: trace.accel,
      rotationDeg: integrateRotation(trace.rotationRates),
      frames: analyseFrames(renderScene("depth")),
    });
    expect(verdict.tremor.pass).toBe(true);
    expect(verdict.parallax.pass).toBe(true);
  });

  it("a stationary camera with no motion sensors is refused before any replay", () => {
    const verdict = evaluateSweep({ accelMagnitudes: [], rotationDeg: 0, frames: analyseFrames(renderScene("static")) });
    expect(verdict.tremor).toMatchObject({ pass: false, error: "TremorAttestationFailed(0, 100)" });
    expect(verdict.parallax.pass).toBe(false);
  });

  it("names both substitutes and still states that a real claim is refused", () => {
    expect(REPLAY_DISCLOSURE).toContain("synthetic handheld trace replaced this device's motion sensors");
    expect(REPLAY_DISCLOSURE).toContain("bundled sample footage replaced its camera frames");
    expect(REPLAY_DISCLOSURE).toContain("a real claim from it is refused");
    expect(REPLAY_DISCLOSURE).not.toMatch(/recorded/i);
  });
});
