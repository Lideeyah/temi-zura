import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { FOOTAGE_FPS, renderFrame, SCENES, type SceneSpec } from "../../src/lib/footage";
import { FAKE_CAMERA_PATH, STATIC_CAMERA_PATH } from "./paths";

/** Write a greyscale Y4M video of a scene for Chromium's fake camera. */
function writeY4m(path: string, spec: SceneSpec, frames = 150) {
  const width = 160;
  const height = 120;
  const chroma = new Uint8Array((width / 2) * (height / 2)).fill(128);
  const parts: Buffer[] = [Buffer.from(`YUV4MPEG2 W${width} H${height} F${FOOTAGE_FPS}:1 Ip A1:1 C420jpeg\n`)];
  for (let t = 0; t < frames; t++) {
    const frame = renderFrame(spec, t, width, height);
    parts.push(Buffer.from("FRAME\n"), Buffer.from(frame.data), Buffer.from(chroma), Buffer.from(chroma));
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.concat(parts));
}

/**
 * Two fake cameras, so the browser tests exercise the real getUserMedia path:
 * one pans across a scene with genuine parallax between its near and far
 * layers, and one shows a single frame that never moves.
 */
export default function globalSetup() {
  writeY4m(FAKE_CAMERA_PATH, SCENES.depth);
  writeY4m(STATIC_CAMERA_PATH, SCENES.static);
}
