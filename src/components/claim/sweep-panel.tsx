"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Play, RotateCcw, ShieldAlert, Smartphone } from "lucide-react";
import { MIN_JITTER_VARIANCE, MIN_PARALLAX_SCORE, SWEEP_DURATION_MS } from "@/lib/constants";
import { recordedHandheldTrace } from "@/lib/footage";
import { sha256Hex } from "@/lib/hashing";
import { captureFrames, captureMotion, footageFrames, openCamera, requestMotionPermission } from "@/lib/sweep-capture";
import {
  FOOTAGE_DISCLOSURE,
  REPLAY_DISCLOSURE,
  analyseFrames,
  evaluateSweep,
  integrateRotation,
  type GreyFrame,
  type SweepVerdict,
} from "@/lib/sweep";
import { Badge, Button, cx } from "../ui";

export type SweepMode = "measured" | "replayed" | "spoof";

export interface SweepAttempt {
  id: number;
  at: string;
  mode: SweepMode;
  camera: "live" | "footage";
  motionEvents: number;
  verdict: SweepVerdict;
  evidenceHash: string;
}

export type GateState = "pending" | "running" | "pass" | "fail";

export function GateRow({
  index,
  title,
  state,
  detail,
  testId,
}: {
  index: number;
  title: string;
  state: GateState;
  detail: React.ReactNode;
  testId: string;
}) {
  const tone = { pending: "text-muted", running: "text-steel", pass: "text-moss", fail: "text-rust" }[state];
  const dot = { pending: "bg-hairline", running: "bg-steel animate-pulse", pass: "bg-moss", fail: "bg-rust" }[state];
  const label = { pending: "Waiting", running: "Measuring", pass: "Passed", fail: "Refused" }[state];
  return (
    <div className="flex items-start gap-3 py-3" data-testid={testId} data-state={state}>
      <span className={cx("mt-1.5 size-2.5 shrink-0 rounded-full", dot)} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium">
            Gate {index} · {title}
          </p>
          <span className={cx("text-xs font-medium", tone)}>{label}</span>
        </div>
        <div className={cx("num mt-1 text-xs leading-5 break-all", tone)}>{detail}</div>
      </div>
    </div>
  );
}

function describe(attempt: SweepAttempt): string {
  const v = attempt.verdict;
  const errors = [v.tremor, v.parallax].filter((g) => !g.pass).map((g) => (g as { error: string }).error);
  return [
    attempt.mode,
    `camera ${attempt.camera}`,
    `motion events ${attempt.motionEvents}`,
    `σ×10⁴ ${v.jitter}`,
    `spread ${v.inputs.spread.toFixed(3)}`,
    `pan ${v.inputs.meanPan.toFixed(2)}`,
    `rotation ${v.inputs.rotation.toFixed(1)}°`,
    `parallax ${v.components.score}`,
    errors.length ? errors.join(" ") : "PASS",
  ].join(" · ");
}

export function SweepPanel({
  onAttempt,
  identityState,
  identityDetail,
}: {
  onAttempt: (attempt: SweepAttempt) => void;
  identityState: GateState;
  identityDetail: React.ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [running, setRunning] = useState<SweepMode | null>(null);
  const [progress, setProgress] = useState(0);
  const [attempts, setAttempts] = useState<SweepAttempt[]>([]);
  const [cameraState, setCameraState] = useState<"off" | "live" | "none">("off");
  const nextId = useRef(1);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const measured = attempts.find((a) => a.mode === "measured");
  const noSensors = measured !== undefined && measured.motionEvents === 0;
  const refusedForReal = measured !== undefined && !measured.verdict.pass;
  const replayOffered = refusedForReal && noSensors;
  const latest = attempts[0];
  const usedFootage = attempts.some((a) => a.camera === "footage" && a.mode !== "spoof");

  async function ensureCamera(): Promise<HTMLVideoElement | null> {
    if (streamRef.current && videoRef.current) return videoRef.current;
    const stream = await openCamera();
    if (!stream || !videoRef.current) {
      setCameraState("none");
      return null;
    }
    streamRef.current = stream;
    videoRef.current.srcObject = stream;
    await videoRef.current.play().catch(() => undefined);
    await new Promise((r) => setTimeout(r, 250));
    setCameraState("live");
    return videoRef.current;
  }

  async function run(mode: SweepMode) {
    if (running) return;
    // Motion permission must be requested inside the tap on iOS.
    const motionAllowed = mode === "measured" ? requestMotionPermission() : Promise.resolve(false);
    setRunning(mode);
    setProgress(0);
    const started = performance.now();
    const ticker = window.setInterval(() => setProgress(Math.min(1, (performance.now() - started) / SWEEP_DURATION_MS)), 80);

    try {
      await motionAllowed;
      let frames: GreyFrame[];
      let camera: "live" | "footage";
      const motionPromise =
        mode === "measured"
          ? captureMotion()
          : new Promise<{ accel: number[]; rotationSamples: { rate: number; dtMs: number }[]; events: number }>((resolve) => {
              const trace = recordedHandheldTrace();
              window.setTimeout(() => resolve({ accel: trace.accel, rotationSamples: trace.rotationRates, events: 0 }), SWEEP_DURATION_MS);
            });

      if (mode === "spoof") {
        // A photograph of the machine held up to the camera: one flat plane.
        frames = footageFrames("flat");
        camera = "footage";
      } else {
        const video = await ensureCamera();
        if (video) {
          frames = await captureFrames(video);
          camera = "live";
        } else {
          frames = footageFrames("depth");
          camera = "footage";
        }
      }
      const motionResult = await motionPromise;

      const verdict = evaluateSweep({
        accelMagnitudes: motionResult.accel,
        rotationDeg: integrateRotation(motionResult.rotationSamples),
        frames: analyseFrames(frames),
      });
      const at = new Date().toISOString();
      const evidenceHash = await sha256Hex(
        JSON.stringify({ at, mode, camera, jitter: verdict.jitter, inputs: verdict.inputs, score: verdict.components.score, pass: verdict.pass }),
      );
      const attempt: SweepAttempt = {
        id: nextId.current++,
        at,
        mode,
        camera,
        motionEvents: mode === "measured" ? motionResult.events : 0,
        verdict,
        evidenceHash,
      };
      console.info(`[Tèmi sweep] ${describe(attempt)}`);
      if (mode === "replayed") console.info(`[Tèmi sweep] ${REPLAY_DISCLOSURE}`);
      if (camera === "footage" && mode !== "spoof") console.info(`[Tèmi sweep] ${FOOTAGE_DISCLOSURE}`);
      setAttempts((list) => [attempt, ...list]);
      onAttempt(attempt);
    } finally {
      window.clearInterval(ticker);
      setProgress(1);
      setRunning(null);
    }
  }

  const tremorState: GateState = running ? "running" : latest ? (latest.verdict.tremor.pass ? "pass" : "fail") : "pending";
  const parallaxState: GateState = running ? "running" : latest ? (latest.verdict.parallax.pass ? "pass" : "fail") : "pending";

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-control border border-hairline bg-ink" style={{ aspectRatio: "4 / 3" }}>
            <video ref={videoRef} className="absolute inset-0 size-full object-cover" playsInline muted aria-label="Camera view for the sweep" />
            {cameraState !== "live" ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-surface/80">
                <Smartphone className="size-5" aria-hidden />
                {cameraState === "none"
                  ? "No camera available. The sweep will use bundled footage and say so."
                  : "Hold the phone at the machine and sweep slowly left to right for three seconds."}
              </div>
            ) : null}
            {running ? (
              <div className="absolute inset-x-0 bottom-0 h-1 bg-surface/20">
                <div className="h-full bg-steel" style={{ width: `${progress * 100}%` }} />
              </div>
            ) : null}
            <span className="absolute top-2 left-2 rounded bg-surface/90 px-2 py-0.5 text-[11px] font-medium text-muted">
              On this device · nothing uploads
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void run("measured")} disabled={Boolean(running)} data-testid="sweep-run">
              {running === "measured" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4" aria-hidden />}
              {measured ? "Run the sweep again" : "Run the sweep"}
            </Button>
            <Button variant="danger" onClick={() => void run("spoof")} disabled={Boolean(running)} data-testid="sweep-spoof">
              {running === "spoof" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ShieldAlert className="size-4" aria-hidden />}
              Attempt spoof
            </Button>
          </div>
          <p className="text-xs leading-5 text-muted">
            Attempt spoof points the sweep at a photograph of the machine: one flat plane, held in a genuine hand.
          </p>
        </div>

        <div>
          <div className="divide-y divide-hairline rounded-control border border-hairline bg-surface px-4">
            <GateRow
              index={1}
              title="Handheld tremor"
              state={tremorState}
              testId="gate-tremor"
              detail={
                running
                  ? "Listening to the accelerometer…"
                  : latest
                    ? latest.verdict.tremor.pass
                      ? `σ×10⁴ = ${latest.verdict.jitter} ≥ ${MIN_JITTER_VARIANCE}`
                      : (latest.verdict.tremor as { error: string }).error
                    : `σ ≥ 0.01, σ×10⁴ ≥ ${MIN_JITTER_VARIANCE}. A device nobody is holding is refused.`
              }
            />
            <GateRow
              index={2}
              title="Motion parallax"
              state={parallaxState}
              testId="gate-parallax"
              detail={
                running
                  ? "Correlating quadrant column profiles…"
                  : latest
                    ? latest.verdict.parallax.pass
                      ? `score ${latest.verdict.components.score} ≥ ${MIN_PARALLAX_SCORE}`
                      : (latest.verdict.parallax as { error: string }).error
                    : `Near objects must sweep faster than far ones. Score ≥ ${MIN_PARALLAX_SCORE}/1000.`
              }
            />
            <GateRow index={3} title="Identity" state={identityState} testId="gate-identity" detail={identityDetail} />
          </div>

          {latest ? (
            <dl className="num mt-3 grid grid-cols-3 gap-2 text-[11px] text-muted">
              <div className="rounded-control border border-hairline p-2">
                <dt>structural</dt>
                <dd className="text-sm text-ink">{latest.verdict.components.structural.toFixed(3)}</dd>
              </div>
              <div className="rounded-control border border-hairline p-2">
                <dt>motion</dt>
                <dd className="text-sm text-ink">{latest.verdict.components.motion.toFixed(3)}</dd>
              </div>
              <div className="rounded-control border border-hairline p-2">
                <dt>gyro</dt>
                <dd className="text-sm text-ink">{latest.verdict.components.gyro.toFixed(3)}</dd>
              </div>
            </dl>
          ) : null}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {replayOffered ? (
          <motion.div
            key="evaluator"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="rounded-control border border-steel/30 bg-steel/[0.06] p-4"
            data-testid="evaluator-banner"
          >
            <p className="flex items-center gap-2 text-sm font-medium text-steel">
              <Badge tone="steel">Evaluator mode</Badge> This device reported no accelerometer and no gyroscope.
            </p>
            <p className="mt-2 text-sm leading-6 text-ink">
              The real sweep above was refused, and that refusal is the gate working. Without a gyroscope the parallax score
              cannot pass 800 against a threshold of {MIN_PARALLAX_SCORE}, so a laptop is refused by construction. To see the
              approval path, replay a recorded handheld motion trace. The camera stays live; only the accelerometer and
              gyroscope this hardware does not have are substituted.
            </p>
            <Button className="mt-3" variant="secondary" onClick={() => void run("replayed")} disabled={Boolean(running)} data-testid="sweep-replay">
              {running === "replayed" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RotateCcw className="size-4" aria-hidden />}
              Replay sensor telemetry, labelled
            </Button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {attempts.some((a) => a.mode === "replayed") ? (
        <p className="rounded-control border border-ochre/40 bg-ochre/[0.08] p-3 text-sm font-medium text-ochre" role="status" data-testid="replay-disclosure">
          {REPLAY_DISCLOSURE}
        </p>
      ) : null}
      {usedFootage ? (
        <p className="rounded-control border border-ochre/40 bg-ochre/[0.08] p-3 text-sm text-ochre" role="status">
          {FOOTAGE_DISCLOSURE}
        </p>
      ) : null}

      {attempts.length ? (
        <div className="rounded-control border border-hairline bg-ink p-3" aria-label="Sweep console">
          <p className="label text-surface/60">Console</p>
          <ol className="num mt-2 space-y-1.5 text-[11.5px] leading-5" data-testid="sweep-console">
            {attempts.map((a) => (
              <li key={a.id} className={a.verdict.pass ? "text-console-pass" : "text-console-fail"}>
                <span className="text-surface/50">#{a.id} </span>
                {describe(a)}
                {a.mode === "replayed" ? <span className="block text-console-note">{REPLAY_DISCLOSURE}</span> : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
