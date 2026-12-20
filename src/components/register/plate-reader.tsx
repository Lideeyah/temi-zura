"use client";

import { useEffect, useRef, useState } from "react";
import { ScanLine } from "lucide-react";
import { shortHash } from "@/lib/hashing";
import { loadPlateImage, onOcrProgress, preprocess, recognise } from "@/lib/ocr-client";
import { CONFUSION_SETS, equivalentReadings, extractCandidates, serialAssetId, type SerialCandidate } from "@/lib/plate";
import { Viewfinder, type Rect } from "../instruments/viewfinder";
import { Button, cx, Field, ICON, MetricRow, Notice, Segmented, Select } from "../ui/primitives";

export interface PlateSample {
  src: string;
  label: string;
}

type Status =
  | { kind: "idle" }
  | { kind: "reading"; progress: number }
  | { kind: "read"; text: string }
  | { kind: "error"; message: string };

/** The ochre box. On camera it is exactly the region cropped for the reader. */
const PLATE_BOX: Rect = { x: 0.08, y: 0.27, w: 0.84, h: 0.46 };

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
        canvas = preprocess(video, w, h, { x: w * PLATE_BOX.x, y: h * PLATE_BOX.y, w: w * PLATE_BOX.w, h: h * PLATE_BOX.h });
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

  const reading = status.kind === "reading";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <p className="eyebrow">Plate source</p>
          <div className="mt-1.5">
            <Segmented
              label="Plate source"
              value={source}
              onChange={setSource}
              options={[
                { id: "sample", label: "Sample plate" },
                { id: "camera", label: "Camera" },
              ]}
            />
          </div>
        </div>
        {source === "sample" && samples.length > 1 ? (
          <Field label="Which plate" className="min-w-0 flex-1">
            <Select aria-label="Sample plate" value={sampleSrc} onChange={(e) => setSampleSrc(e.target.value)}>
              {samples.map((s) => (
                <option key={s.src} value={s.src}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>

      <Viewfinder
        live={source === "camera" && !cameraError}
        plateBox={PLATE_BOX}
        caption={source === "camera" ? "Camera · on this device" : "Bundled sample image"}
        overlay={
          reading ? (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-paper/20">
              <div className="h-full bg-ochre" style={{ width: `${Math.round(status.progress * 100)}%` }} />
            </div>
          ) : null
        }
      >
        {source === "sample" ? (
          // The sample sits exactly in the ochre box, which is what the reader is given.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={sampleSrc}
            alt="Serial plate"
            className="absolute object-contain"
            style={{
              left: `${PLATE_BOX.x * 100}%`,
              top: `${PLATE_BOX.y * 100}%`,
              width: `${PLATE_BOX.w * 100}%`,
              height: `${PLATE_BOX.h * 100}%`,
            }}
          />
        ) : (
          <video ref={videoRef} className="absolute inset-0 size-full object-cover" playsInline muted aria-label="Camera view" />
        )}
      </Viewfinder>

      {source === "camera" && cameraError ? (
        <Notice tone="rust" title={cameraError} role="alert">
          Use the sample plate instead.
        </Notice>
      ) : null}

      <div>
        <Button onClick={() => void read()} loading={reading} data-testid={`${testIdPrefix}-read`}>
          {reading ? null : <ScanLine {...ICON} aria-hidden />}
          {reading ? `Reading plate · ${Math.round(status.progress * 100)}%` : "Read the plate"}
        </Button>
        <p className="mt-1.5 text-[11px] leading-snug text-slate-strong">Reading runs on this device. The image is not uploaded.</p>
      </div>

      {status.kind === "error" ? <Notice tone="rust" title={status.message} role="alert" /> : null}

      {status.kind === "read" ? (
        candidates.length === 0 ? (
          <Notice tone="rust" title="No serial-shaped text found." role="alert">
            Move closer, steady the plate inside the ochre box and read again.
          </Notice>
        ) : (
          <div className="space-y-3">
            <p className="eyebrow">Which of these is the serial?</p>
            <div className="cascade flex flex-wrap gap-2" role="radiogroup" aria-label="Serial candidates">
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
                      "focus-ring tabular min-h-10 rounded-chip border px-3 text-[12.5px] transition-colors duration-150",
                      active ? "border-ochre/28 bg-ochre/7 text-ink" : "border-hairline-strong bg-card hover:bg-ink/[0.04]",
                    )}
                    title={c.reason}
                  >
                    {c.token}
                  </button>
                );
              })}
            </div>
            {selected ? (
              <div className="cascade rounded-control border border-hairline bg-paper-raised px-3 py-2.5">
                <MetricRow label="As read" value={selected.token} />
                <MetricRow label="Canonical form" value={selected.normalised} />
                <MetricRow label="Identity" value={shortHash(serialAssetId(selected.token), 10, 8)} title={serialAssetId(selected.token)} />
                <MetricRow label="Equivalent readings" value={equivalentReadings(selected.token).toLocaleString("en-US")} />
                <p className="pt-1 text-[11px] leading-snug text-slate-strong">
                  Every one of those readings lands on the same machine, because {CONFUSION_SETS.map((s) => s.join("/")).join(", ")}{" "}
                  are each read as one character.
                </p>
              </div>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}
