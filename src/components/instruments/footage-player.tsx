"use client";

import { useEffect, useMemo, useRef } from "react";
import { FOOTAGE_FPS, FOOTAGE_HEIGHT, FOOTAGE_WIDTH, renderScene, type SceneKind } from "@/lib/footage";

/**
 * Plays bundled sample footage in the viewfinder while it stands in for the
 * camera, so the screen shows the frames the gates are actually reading rather
 * than the live camera behind them.
 */
export function FootagePlayer({ kind, playing }: { kind: SceneKind; playing: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frames = useMemo(() => renderScene(kind), [kind]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const image = ctx.createImageData(FOOTAGE_WIDTH, FOOTAGE_HEIGHT);
    const draw = (index: number) => {
      const { data } = frames[index];
      for (let p = 0, i = 0; p < data.length; p++, i += 4) {
        image.data[i] = image.data[i + 1] = image.data[i + 2] = data[p];
        image.data[i + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
    };
    let index = 0;
    draw(index);
    if (!playing) return;
    const timer = window.setInterval(() => {
      index = (index + 1) % frames.length;
      draw(index);
    }, 1000 / FOOTAGE_FPS);
    return () => window.clearInterval(timer);
  }, [frames, playing]);

  return (
    <canvas
      ref={canvasRef}
      width={FOOTAGE_WIDTH}
      height={FOOTAGE_HEIGHT}
      className="absolute inset-0 size-full object-cover [image-rendering:pixelated]"
      data-testid="footage-player"
      data-scene={kind}
      aria-label="Bundled sample footage standing in for the camera"
    />
  );
}
