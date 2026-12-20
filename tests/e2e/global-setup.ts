import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { FOOTAGE_FPS, renderFrame, SCENES } from "../../src/lib/footage";
import { FAKE_CAMERA_PATH } from "./paths";

/**
 * Writes a Y4M video of the depth scene for Chromium's fake camera, so the
 * browser test exercises the real getUserMedia path with a scene that has
 * genuine parallax between its near and far layers.
 */
export default function globalSetup() {
  const width = 160;
  const height = 120;
  const frames = 150;
  const chroma = new Uint8Array((width / 2) * (height / 2)).fill(128);
  const parts: Buffer[] = [Buffer.from(`YUV4MPEG2 W${width} H${height} F${FOOTAGE_FPS}:1 Ip A1:1 C420jpeg\n`)];
  for (let t = 0; t < frames; t++) {
    const frame = renderFrame(SCENES.depth, t, width, height);
    parts.push(Buffer.from("FRAME\n"), Buffer.from(frame.data), Buffer.from(chroma), Buffer.from(chroma));
  }
  mkdirSync(dirname(FAKE_CAMERA_PATH), { recursive: true });
  writeFileSync(FAKE_CAMERA_PATH, Buffer.concat(parts));
}
