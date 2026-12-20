"use client";

/**
 * Browser side of the sweep: listens to device motion and samples the camera
 * for three seconds, entirely on this device. Decisions are made by the pure
 * functions in sweep.ts.
 */

import { SWEEP_DURATION_MS } from "./constants";
import { FOOTAGE_HEIGHT, FOOTAGE_WIDTH, renderScene } from "./footage";
import type { GreyFrame } from "./sweep";

export interface MotionCapture {
  accel: number[];
  rotationSamples: { rate: number; dtMs: number }[];
  /** Device motion events that carried real readings. Zero means no accelerometer. */
  events: number;
}

export interface CameraCapture {
  frames: GreyFrame[];
  source: "live" | "footage";
}

type MotionPermissionApi = { requestPermission?: () => Promise<"granted" | "denied"> };

/** iOS asks for motion access; it must be requested from inside a tap. */
export async function requestMotionPermission(): Promise<boolean> {
  const api = (typeof DeviceMotionEvent !== "undefined" ? DeviceMotionEvent : undefined) as unknown as MotionPermissionApi | undefined;
  if (api?.requestPermission) {
    try {
      return (await api.requestPermission()) === "granted";
    } catch {
      return false;
    }
  }
  return true;
}

export function captureMotion(durationMs = SWEEP_DURATION_MS, onSample?: (magnitude: number) => void): Promise<MotionCapture> {
  return new Promise((resolve) => {
    const result: MotionCapture = { accel: [], rotationSamples: [], events: 0 };
    let last = 0;
    const onMotion = (event: DeviceMotionEvent) => {
      const a = event.accelerationIncludingGravity;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      result.events++;
      const magnitude = Math.hypot(a.x, a.y, a.z);
      result.accel.push(magnitude);
      onSample?.(magnitude);
      const r = event.rotationRate;
      const now = event.timeStamp;
      const dt = last ? now - last : event.interval || 16;
      last = now;
      if (r && r.alpha !== null && r.beta !== null && r.gamma !== null) {
        result.rotationSamples.push({ rate: Math.hypot(r.alpha, r.beta, r.gamma), dtMs: dt });
      }
    };
    window.addEventListener("devicemotion", onMotion);
    window.setTimeout(() => {
      window.removeEventListener("devicemotion", onMotion);
      resolve(result);
    }, durationMs);
  });
}

function toGrey(ctx: CanvasRenderingContext2D, width: number, height: number): GreyFrame {
  const { data } = ctx.getImageData(0, 0, width, height);
  const grey = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    grey[p] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  }
  return { width, height, data: grey };
}

/** Open the rear camera if there is one. */
export async function openCamera(): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
  } catch {
    return null;
  }
}

type FrameCallbackVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
  cancelVideoFrameCallback?: (id: number) => void;
};

/** Sample each new camera frame for the sweep, downscaled to the analysis size. */
export function captureFrames(video: HTMLVideoElement, durationMs = SWEEP_DURATION_MS): Promise<GreyFrame[]> {
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = FOOTAGE_WIDTH;
    canvas.height = FOOTAGE_HEIGHT;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const frames: GreyFrame[] = [];
    const v = video as FrameCallbackVideo;
    const started = performance.now();
    let done = false;
    let intervalId: number | null = null;
    let callbackId: number | null = null;

    const grab = () => {
      if (done) return;
      if (v.videoWidth) {
        ctx.drawImage(v, 0, 0, FOOTAGE_WIDTH, FOOTAGE_HEIGHT);
        frames.push(toGrey(ctx, FOOTAGE_WIDTH, FOOTAGE_HEIGHT));
      }
      if (performance.now() - started >= durationMs) finish();
      else if (v.requestVideoFrameCallback) callbackId = v.requestVideoFrameCallback(grab);
    };
    const finish = () => {
      if (done) return;
      done = true;
      if (intervalId !== null) window.clearInterval(intervalId);
      if (callbackId !== null) v.cancelVideoFrameCallback?.(callbackId);
      resolve(frames);
    };

    if (v.requestVideoFrameCallback) callbackId = v.requestVideoFrameCallback(grab);
    else intervalId = window.setInterval(grab, 66);
    window.setTimeout(finish, durationMs + 250);
  });
}

/** Bundled footage, for the evaluator replay, the spoof, and a device with no camera. Labelled wherever it is used. */
export function footageFrames(kind: "depth" | "flat"): GreyFrame[] {
  return renderScene(kind);
}
