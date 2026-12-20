"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImageIcon, Loader2, ScanLine } from "lucide-react";
import { shortHash } from "@/lib/hashing";
import { loadPlateImage, onOcrProgress, preprocess, recognise } from "@/lib/ocr-client";
import { CONFUSION_SETS, equivalentReadings, extractCandidates, serialAssetId, type SerialCandidate } from "@/lib/plate";
import { Button, cx } from "../ui";

export interface PlateSample {
  src: string;
  label: string;
}

type Status =
  | { kind: "idle" }
  | { kind: "reading"; progress: number }
  | { kind: "read"; text: string }
  | { kind: "error"; message: string };

/** The reticle: the band of the frame the reader looks at. */
const RETICLE = { x: 0.08, y: 0.3, w: 0.84, h: 0.4 };

export function PlateReader({
  samples,
  onSelect,
  selected,
  testIdPrefix = "plate",
}: {
  samples: PlateSample[];
  onSelect: (candidate: SerialCandidate | null) => void;
  selected: SerialCandidate | null;
  testIdPrefix?: string;
}) {
  const [source, setSource] = useState<"sample" | "camera">("sample");
  const [sampleSrc, setSampleSrc] = useState(samples[0]?.src ?? "");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [candidates, setCandidates] = useState<SerialCandidate[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    setSampleSrc(samples[0]?.src ?? "");
  }, [samples]);

  useEffect(() => {
    if (source !== "camera") return;
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser has no camera access.");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraError(null);
      } catch (error) {
        setCameraError(error instanceof Error ? error.message : "The camera could not be opened.");
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [source]);

  async function read() {
    setStatus({ kind: "reading", progress: 0 });
    setCandidates([]);
    onSelect(null);
    onOcrProgress((p) => setStatus({ kind: "reading", progress: p }));
    try {
      let canvas: HTMLCanvasElement;
      if (source === "camera") {
        const video = videoRef.current;
        if (!video || !video.videoWidth) throw new Error("The camera has not produced a frame yet.");
        const w = video.videoWidth;
        const h = video.videoHeight;
        canvas = preprocess(video, w, h, { x: w * RETICLE.x, y: h * RETICLE.y, w: w * RETICLE.w, h: h * RETICLE.h });
      } else {
        canvas = await loadPlateImage(sampleSrc);
      }
      const text = await recognise(canvas);
      const found = extractCandidates(text);
      setCandidates(found);
      setStatus({ kind: "read", text });
      if (found[0]) onSelect(found[0]);
    } catch (error) {
      setStatus({ kind: "error", message: error instanceof Error ? error.message : "The plate could not be read." });
    } finally {
      onOcrProgress(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Plate source">
        {(
          [
            ["sample", "Sample plate", ImageIcon],
            ["camera", "Camera", Camera],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={source === key}
            onClick={() => setSource(key)}
            className={cx(
              "inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm",
              source === key ? "border-ink bg-ink text-surface" : "border-hairline bg-surface text-ink hover:border-ink/40",
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
        {source === "sample" && samples.length > 1 ? (
          <select
            aria-label="Sample plate"
            value={sampleSrc}
            onChange={(e) => setSampleSrc(e.target.value)}
            className="h-10 rounded-full border border-hairline bg-surface px-3 text-sm"
          >
            {samples.map((s) => (
              <option key={s.src} value={s.src}>
                {s.label}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <div className="relative overflow-hidden rounded-control border border-hairline bg-ink/[0.03]" style={{ aspectRatio: "15 / 8" }}>
        {source === "sample" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={sampleSrc} alt="Serial plate" className="absolute inset-0 size-full object-contain" />
        ) : (
          <video ref={videoRef} className="absolute inset-0 size-full object-cover" playsInline muted aria-label="Camera view" />
        )}
        <div
          className="pointer-events-none absolute rounded-md border-2 border-ochre"
          style={{
            left: `${RETICLE.x * 100}%`,
            top: `${RETICLE.y * 100}%`,
            width: `${RETICLE.w * 100}%`,
            height: `${RETICLE.h * 100}%`,
            boxShadow: "0 0 0 9999px rgb(31 36 47 / 0.12)",
          }}
          aria-hidden
        />
        <span className="absolute top-2 left-2 rounded bg-surface/90 px-2 py-0.5 text-[11px] font-medium text-ochre">
          {source === "camera" ? "Hold the plate inside the frame" : "Bundled sample image"}
        </span>
        {status.kind === "reading" ? (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-hairline">
            <div className="h-full bg-steel transition-[width] duration-200" style={{ width: `${Math.round(status.progress * 100)}%` }} />
          </div>
        ) : null}
      </div>
      {source === "camera" && cameraError ? (
        <p className="text-sm text-rust" role="alert">
          {cameraError} Use the sample plate instead.
        </p>
      ) : null}

      <Button onClick={() => void read()} disabled={status.kind === "reading"} data-testid={`${testIdPrefix}-read`}>
        {status.kind === "reading" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ScanLine className="size-4" aria-hidden />}
        {status.kind === "reading" ? `Reading plate · ${Math.round(status.progress * 100)}%` : "Read the plate"}
      </Button>
      <p className="text-xs leading-5 text-muted">Reading runs on this device. The image is not uploaded.</p>

      {status.kind === "error" ? (
        <p className="text-sm text-rust" role="alert">
          {status.message}
        </p>
      ) : null}

      {status.kind === "read" ? (
        candidates.length === 0 ? (
          <p className="text-sm text-rust" role="alert">
            No serial-shaped text found. Move closer, steady the plate inside the frame and read again.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-medium">Which of these is the serial?</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Serial candidates">
              {candidates.map((c) => {
                const active = selected?.token === c.token;
                return (
                  <button
                    key={c.token}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelect(c)}
                    data-testid={`${testIdPrefix}-candidate`}
                    className={cx(
                      "num min-h-10 rounded-full border px-3.5 text-sm",
                      active ? "border-ochre bg-ochre/10 text-ink" : "border-hairline bg-surface hover:border-ink/40",
                    )}
                    title={c.reason}
                  >
                    {c.token}
                  </button>
                );
              })}
            </div>
            {selected ? (
              <dl className="grid gap-x-4 gap-y-1 rounded-control border border-hairline bg-paper p-3 text-xs sm:grid-cols-[auto_1fr]">
                <dt className="text-muted">As read</dt>
                <dd className="num">{selected.token}</dd>
                <dt className="text-muted">Canonical form</dt>
                <dd className="num">{selected.normalised}</dd>
                <dt className="text-muted">Identity</dt>
                <dd className="num break-all">{shortHash(serialAssetId(selected.token), 14, 8)}</dd>
                <dt className="text-muted">Equivalent readings</dt>
                <dd>
                  <span className="num">{equivalentReadings(selected.token).toLocaleString("en-US")}</span> ways to read this
                  plate land on the same machine, because {CONFUSION_SETS.map((s) => s.join("/")).join(", ")} are read as
                  one character each.
                </dd>
              </dl>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}
