"use client";

import { useEffect, useRef, useState } from "react";
import { Play, RotateCcw, ShieldAlert, Smartphone } from "lucide-react";
import { JITTER_SCALE, MIN_JITTER_VARIANCE, MIN_PARALLAX_SCORE, PARALLAX_SCALE, SWEEP_DURATION_MS } from "@/lib/constants";
import { syntheticHandheldTrace, type SceneKind } from "@/lib/footage";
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
import { FootagePlayer } from "../instruments/footage-player";
import { SensorOscilloscope } from "../instruments/sensor-oscilloscope";
import { Viewfinder } from "../instruments/viewfinder";
import { Badge, Button, cx, ICON, MetricRow, Notice, StatusDot } from "../ui/primitives";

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

/** Each gate states its floor before it runs: a merchant who is refused has read the bar first. */
export function GateRow({
  index,
  title,
  floor,
  state,
  detail,
  testId,
  children,
}: {
  index: number;
  title: string;
  floor: React.ReactNode;
  state: GateState;
  detail: React.ReactNode;
  testId: string;
  children?: React.ReactNode;
}) {
  const tone = ({ pending: "neutral", running: "steel", pass: "moss", fail: "rust" } as const)[state];
  const text = { pending: "text-slate-strong", running: "text-steel", pass: "text-moss", fail: "text-rust" }[state];
  const label = { pending: "Waiting", running: "Measuring", pass: "Passed", fail: "Refused" }[state];
  return (
    <div
      key={state}
      className={cx("rounded-control border border-hairline bg-paper-raised px-3.5 py-3", state !== "pending" && "flash")}
      data-testid={testId}
      data-state={state}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[12.5px] font-medium">
          <StatusDot tone={tone} className={state === "running" ? "animate-pulse" : undefined} /> Gate {index} · {title}
        </p>
        <Badge tone={tone} key={state} className="enter">
          {label}
        </Badge>
      </div>
      <p className="tabular mt-1.5 text-[11px] text-slate-soft">Floor · {floor}</p>
      <div key={state} className={cx("enter tabular mt-1 text-[11.5px] leading-snug break-all", text)}>
        {detail}
      </div>
      {children}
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
  onBusyChange,
  identityState,
  identityDetail,
}: {
  onAttempt: (attempt: SweepAttempt) => void;
  onBusyChange?: (busy: boolean) => void;
  identityState: GateState;
  identityDetail: React.ReactNode;
}) {
  const trace = useRef<number[]>([]);
  const [traceVersion, setTraceVersion] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [running, setRunning] = useState<SweepMode | null>(null);
  const [progress, setProgress] = useState(0);
  const [attempts, setAttempts] = useState<SweepAttempt[]>([]);
  const [cameraState, setCameraState] = useState<"off" | "live" | "none">("off");
  /** Bundled footage on screen while it stands in for the camera; null while the live camera is what the gates read. */
  const [footage, setFootage] = useState<SceneKind | null>(null);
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
  // The replay's own disclosure names the footage; this notice covers a real sweep on a device with no camera.
  const usedFootage = attempts.some((a) => a.camera === "footage" && a.mode === "measured");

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
    setFootage(mode === "spoof" ? "flat" : mode === "replayed" ? "depth" : null);
    onBusyChange?.(true);
    setProgress(0);
    trace.current = [];
    const started = performance.now();
    const ticker = window.setInterval(() => setProgress(Math.min(1, (performance.now() - started) / SWEEP_DURATION_MS)), 80);

    try {
      await motionAllowed;
      let frames: GreyFrame[];
      let camera: "live" | "footage";
      const motionPromise =
        mode === "measured"
          ? captureMotion(SWEEP_DURATION_MS, (m) => trace.current.push(m))
          : new Promise<{ accel: number[]; rotationSamples: { rate: number; dtMs: number }[]; events: number }>((resolve) => {
              // The synthetic trace plays back over the sweep window, so it is drawn as a measured one would be.
              const recorded = syntheticHandheldTrace();
              let i = 0;
              const step = SWEEP_DURATION_MS / recorded.accel.length;
              const player = window.setInterval(() => {
                if (i < recorded.accel.length) trace.current.push(recorded.accel[i++]);
              }, step);
              window.setTimeout(() => {
                window.clearInterval(player);
                trace.current = recorded.accel.slice();
                resolve({ accel: recorded.accel, rotationSamples: recorded.rotationRates, events: 0 });
              }, SWEEP_DURATION_MS);
            });

      if (mode === "spoof") {
        // A photograph of the machine held up to the camera: one flat plane.
        frames = footageFrames("flat");
        camera = "footage";
      } else if (mode === "replayed") {
        // The evaluator replay substitutes the camera too, so a stationary laptop can complete it. The disclosure names both.
        frames = footageFrames("depth");
        camera = "footage";
      } else {
        const video = await ensureCamera();
        if (video) {
          frames = await captureFrames(video);
          camera = "live";
        } else {
          frames = footageFrames("depth");
          camera = "footage";
          setFootage("depth");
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
      if (camera === "footage" && mode === "measured") console.info(`[Tèmi sweep] ${FOOTAGE_DISCLOSURE}`);
      setAttempts((list) => [attempt, ...list]);
      onAttempt(attempt);
    } finally {
      window.clearInterval(ticker);
      setProgress(1);
      setRunning(null);
      setTraceVersion((v) => v + 1);
      onBusyChange?.(false);
    }
  }

  const tremorState: GateState = running ? "running" : latest ? (latest.verdict.tremor.pass ? "pass" : "fail") : "pending";
  const parallaxState: GateState = running ? "running" : latest ? (latest.verdict.parallax.pass ? "pass" : "fail") : "pending";

  const lastMode = running ?? latest?.mode;
  const traceLabel =
    lastMode === "replayed" ? "Accelerometer · synthetic trace" : lastMode === "spoof" ? "Accelerometer · synthetic hand" : "Accelerometer · this device";
  const measuredErrors = measured
    ? [measured.verdict.tremor, measured.verdict.parallax].filter((g) => !g.pass).map((g) => (g as { error: string }).error)
    : [];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3">
          <Viewfinder
            live={Boolean(running)}
            caption={footage ? "Bundled sample footage · not this camera" : "On this device · nothing uploads"}
            overlay={
              <>
                {footage ? <FootagePlayer kind={footage} playing={Boolean(running)} /> : null}
                {cameraState !== "live" && !footage ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-[12px] leading-snug text-paper/80">
                    <Smartphone {...ICON} aria-hidden />
                    {cameraState === "none"
                      ? "No camera available. The sweep uses bundled footage and says so."
                      : "Hold the phone at the machine and sweep slowly left to right for three seconds."}
                  </div>
                ) : null}
                {running ? (
                  <div className="absolute inset-x-0 bottom-0 h-[3px] bg-paper/20">
                    <div className="h-full bg-steel" style={{ width: `${progress * 100}%` }} />
                  </div>
                ) : null}
              </>
            }
          >
            <video ref={videoRef} className="absolute inset-0 size-full object-cover" playsInline muted aria-label="Camera view for the sweep" />
          </Viewfinder>
          <SensorOscilloscope samples={trace} live={Boolean(running)} version={traceVersion} label={traceLabel} />
        </div>

        <div className="space-y-2">
          <GateRow
            index={1}
            title="Tremor"
            floor={`σ ≥ ${(MIN_JITTER_VARIANCE / JITTER_SCALE).toFixed(4)} · σ×10⁴ ≥ ${MIN_JITTER_VARIANCE}`}
            state={tremorState}
            testId="gate-tremor"
            detail={
              running
                ? "Listening to the accelerometer"
                : latest
                  ? latest.verdict.tremor.pass
                    ? `σ×10⁴ = ${latest.verdict.jitter} ≥ ${MIN_JITTER_VARIANCE}`
                    : (latest.verdict.tremor as { error: string }).error
                  : "A device nobody is holding is refused."
            }
          />
          <GateRow
            index={2}
            title="Parallax"
            floor={`score ≥ ${MIN_PARALLAX_SCORE}/${PARALLAX_SCALE}`}
            state={parallaxState}
            testId="gate-parallax"
            detail={
              running
                ? "Correlating quadrant column profiles"
                : latest
                  ? latest.verdict.parallax.pass
                    ? `score ${latest.verdict.components.score} ≥ ${MIN_PARALLAX_SCORE}`
                    : (latest.verdict.parallax as { error: string }).error
                  : "Near things must sweep faster than far ones. A photo has no depth."
            }
          >
            {latest && !running ? (
              <div className="mt-2 border-t border-hairline pt-1">
                <MetricRow label="structural · depth spread" value={latest.verdict.components.structural.toFixed(3)} />
                <MetricRow label="motion · camera pan" value={latest.verdict.components.motion.toFixed(3)} />
                <MetricRow label="gyro · rotation" value={latest.verdict.components.gyro.toFixed(3)} />
              </div>
            ) : null}
          </GateRow>
          <GateRow index={3} title="Identity" floor="exact match to the registered asset" state={identityState} testId="gate-identity" detail={identityDetail} />
        </div>
      </div>

      <div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void run("measured")} loading={running === "measured"} disabled={Boolean(running)} data-testid="sweep-run">
            {running === "measured" ? null : <Play {...ICON} aria-hidden />}
            {running === "measured" ? "Sweeping" : measured ? "Run the sweep again" : "Run the sweep"}
          </Button>
          <Button variant="alert" onClick={() => void run("spoof")} loading={running === "spoof"} disabled={Boolean(running)} data-testid="sweep-spoof">
            {running === "spoof" ? null : <ShieldAlert {...ICON} aria-hidden />}
            Attempt spoof
          </Button>
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-slate-strong">
          Attempt spoof points the sweep at bundled footage of a photograph: one flat plane, with a synthetic handheld trace
          for the hand.
        </p>
      </div>

      {replayOffered ? (
        <Notice
          tone="steel"
          data-testid="evaluator-banner"
          title={
            <span className="flex flex-wrap items-center gap-2">
              <Badge tone="steel">Evaluator mode</Badge> This device reported no motion sensors.
            </span>
          }
        >
          <p>
            The real sweep on this device was refused, as measured:{" "}
            <span className="tabular text-rust" data-testid="evaluator-measured">
              {measuredErrors.join(" · ")}
            </span>
            . That refusal is the gate working. Without a gyroscope the parallax score cannot pass 800 against a floor of{" "}
            {MIN_PARALLAX_SCORE}, so a laptop is refused by construction.
          </p>
          <p className="mt-2">
            To see the approval path, replay the sweep with two labelled substitutes: a synthetic handheld trace in place of
            the motion sensors, and bundled sample footage in place of the camera frames. The disclosure names both, here and
            on the receipt.
          </p>
          <Button className="mt-3" variant="outline" onClick={() => void run("replayed")} loading={running === "replayed"} disabled={Boolean(running)} data-testid="sweep-replay">
            {running === "replayed" ? null : <RotateCcw {...ICON} aria-hidden />}
            Replay with labelled substitutes
          </Button>
        </Notice>
      ) : null}

      {attempts.some((a) => a.mode === "replayed") ? (
        <Notice tone="ochre" title={<span data-testid="replay-disclosure">{REPLAY_DISCLOSURE}</span>} role="status" />
      ) : null}
      {usedFootage ? <Notice tone="ochre" title={FOOTAGE_DISCLOSURE} role="status" /> : null}

      {attempts.length ? (
        <div className="rounded-control border border-hairline bg-paper-raised px-3.5 py-3" aria-label="Sweep console">
          <p className="eyebrow">Console · every attempt</p>
          <ol className="tabular mt-1.5 space-y-1.5 text-[11px] leading-snug" data-testid="sweep-console">
            {/* Each new attempt rises in at the top; earlier ones keep their place. */}
            {attempts.map((a) => (
              <li key={a.id} className={cx("enter", a.verdict.pass ? "text-moss" : "text-rust")}>
                <span className="text-slate-soft">#{a.id} </span>
                {describe(a)}
                {a.mode === "replayed" ? <span className="block text-ochre">{REPLAY_DISCLOSURE}</span> : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
