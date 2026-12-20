"use client";

/**
 * On-device OCR. The engine, its worker and the English model are served from
 * this origin (see scripts/vendor-ocr.mjs), so a plate image never leaves the
 * device and reading works offline once the page has loaded.
 */

import type { Worker } from "tesseract.js";

let workerPromise: Promise<Worker> | null = null;
let progressListener: ((p: number) => void) | null = null;

export function onOcrProgress(listener: ((p: number) => void) | null) {
  progressListener = listener;
}

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM, PSM } = await import("tesseract.js");
      const base = `${window.location.origin}/vendor/tesseract`;
      const worker = await createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: `${base}/worker.min.js`,
        corePath: `${base}/core`,
        langPath: `${base}/lang`,
        gzip: true,
        workerBlobURL: false,
        cacheMethod: "none",
        logger: (m: { status: string; progress: number }) => {
          if (m.status === "recognizing text") progressListener?.(m.progress);
        },
      });
      await worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/:. ",
        tessedit_pageseg_mode: PSM.AUTO,
        user_defined_dpi: "300",
      });
      return worker;
    })().catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

/**
 * Greyscale, scale to a readable width, Otsu-threshold, and invert light-on-dark
 * plates so the engine always sees dark text on a light ground.
 */
export function preprocess(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  crop?: { x: number; y: number; w: number; h: number },
): HTMLCanvasElement {
  const region = crop ?? { x: 0, y: 0, w: sourceWidth, h: sourceHeight };
  const targetWidth = Math.min(1600, Math.max(900, region.w));
  const scale = targetWidth / region.w;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(region.w * scale);
  canvas.height = Math.round(region.h * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, region.x, region.y, region.w, region.h, 0, 0, canvas.width, canvas.height);

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  const histogram = new Array<number>(256).fill(0);
  const grey = new Uint8ClampedArray(data.length / 4);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const g = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    grey[p] = g;
    histogram[g]++;
  }

  // Otsu's threshold.
  const total = grey.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * histogram[t];
  let sumB = 0;
  let weightB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    weightB += histogram[t];
    if (weightB === 0) continue;
    const weightF = total - weightB;
    if (weightF === 0) break;
    sumB += t * histogram[t];
    const meanB = sumB / weightB;
    const meanF = (sum - sumB) / weightF;
    const between = weightB * weightF * (meanB - meanF) * (meanB - meanF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }

  let dark = 0;
  for (const g of grey) if (g <= threshold) dark++;
  const invert = dark > total / 2;
  for (let p = 0, i = 0; p < grey.length; p++, i += 4) {
    let v = grey[p] > threshold ? 255 : 0;
    if (invert) v = 255 - v;
    data[i] = data[i + 1] = data[i + 2] = v;
    data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export async function recognise(canvas: HTMLCanvasElement): Promise<string> {
  const worker = await getWorker();
  const { data } = await worker.recognize(canvas);
  return data.text;
}

/** Load an image from this origin and preprocess it. */
export async function loadPlateImage(src: string): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  const width = img.naturalWidth || 1200;
  const height = img.naturalHeight || 640;
  return preprocess(img, width, height);
}
