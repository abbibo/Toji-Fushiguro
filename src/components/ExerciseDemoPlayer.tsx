"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Timer, Volume2, VolumeX } from "lucide-react";
import { getCategorySpec, PushUpCategorySlug } from "@/lib/pushup/categories";
import {
  buildTempoSteps,
  TEMPO_PHASE_FREQ,
  TEMPO_PHASE_LABELS,
  tempoStepAt,
  timeUnderTensionSec,
} from "@/lib/training/tempo";
import { renderPoseOverlay } from "@/lib/vision/overlayRenderer";
import { generateSyntheticPoseFrame } from "@/lib/vision/poseSimulator";
import { PoseTrackContinuityManager } from "@/lib/vision/trackingEngine";
import { DEFAULT_TRACKING_CONFIG } from "@/lib/vision/types";

interface ExerciseDemoPlayerProps {
  slug: PushUpCategorySlug;
  tempo?: string;
  targetReps?: number;
  compact?: boolean;
}

const KEY_PHASES: Array<{ id: string; label: string; progress: number }> = [
  { id: "setup", label: "Top Lockout", progress: 0.0 },
  { id: "descent", label: "Descent", progress: 0.25 },
  { id: "bottom", label: "Bottom Depth", progress: 0.5 },
  { id: "press", label: "Concentric", progress: 0.78 },
];

export function ExerciseDemoPlayer({
  slug,
  tempo,
  targetReps = 10,
  compact = false,
}: ExerciseDemoPlayerProps) {
  const spec = getCategorySpec(slug);
  const activeTempo = tempo ?? spec.recommendedTempo;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const managerRef = useRef<PoseTrackContinuityManager>(
    new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG)
  );

  const [playing, setPlaying] = useState(true);
  const [lockedProgress, setLockedProgress] = useState<number | null>(null);
  const [elbowAngleDeg, setElbowAngleDeg] = useState<number>(172);
  const [phaseLabel, setPhaseLabel] = useState<string>("Top Lockout");

  // Tempo metronome guide state (adapted from OpenGym TempoGuide)
  const [tempoActive, setTempoActive] = useState(false);
  const [tempoSound, setTempoSound] = useState(false);
  const [tempoElapsedSec, setTempoElapsedSec] = useState(0);
  const lastStepIdxRef = useRef<number>(-1);

  const tempoSteps = useMemo(
    () => buildTempoSteps(activeTempo, targetReps),
    [activeTempo, targetReps]
  );
  const tut = useMemo(
    () => timeUnderTensionSec(activeTempo, targetReps),
    [activeTempo, targetReps]
  );

  // Canvas2D biomechanical pose demonstrator loop
  useEffect(() => {
    managerRef.current.reset();
    let rafId = 0;
    const started = performance.now();
    let lastDraw = 0;
    let seq = 0;

    const renderFrame = (progress: number, elapsedMs: number, ts: number) => {
      const rawPose = generateSyntheticPoseFrame(
        spec.simulationPreset,
        progress,
        elapsedMs
      );
      const packet = managerRef.current.processDetection({
        frameId: ++seq,
        timestampMs: ts,
        poses2D: [rawPose],
        posesWorld: [rawPose],
        fps: 30,
        inferenceLatencyMs: 6,
        openCvLatencyMs: 0,
        delegate: "SIMULATOR",
        processingWidth: 640,
        processingHeight: 360,
      });

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const repPhase =
            progress >= 0.4 && progress <= 0.6
              ? "BOTTOM_POSITION"
              : progress > 0.1 && progress < 0.4
              ? "DESCENDING"
              : "STARTING_POSITION";
          renderPoseOverlay(ctx, canvas.width, canvas.height, packet, {
            mirror: false,
            showReferenceGhost: true,
            showAngles: true,
            targetBottomAngleDeg: spec.rules.bottomMaxElbowAngleDeg,
            repPhase,
            jointHealth: {},
            formQualityScore: 96,
          });
        }
      }

      if (packet.metrics.activeElbowAngleDeg !== null) {
        setElbowAngleDeg(Math.round(packet.metrics.activeElbowAngleDeg));
      }
      if (progress < 0.12 || progress > 0.9) {
        setPhaseLabel("Top Lockout");
      } else if (progress < 0.42) {
        setPhaseLabel("Eccentric Descent");
      } else if (progress <= 0.58) {
        setPhaseLabel("Bottom Depth");
      } else {
        setPhaseLabel("Concentric Press");
      }
    };

    if (!playing && lockedProgress !== null) {
      // Seed 3 frames so One-Euro filter settles on the scrubbed phase cleanly
      const baseTs = performance.now();
      for (let i = 0; i < 4; i++) {
        renderFrame(lockedProgress, 1200, baseTs + i * 33);
      }
      return;
    }

    const tick = (now: number) => {
      if (playing && now - lastDraw >= 33) {
        lastDraw = now;
        const elapsed = now - started;
        const cycleMs = spec.slug === "explosive" ? 1500 : 2400;
        const progress = (elapsed % cycleMs) / cycleMs;
        renderFrame(progress, elapsed, now);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [lockedProgress, playing, spec.rules.bottomMaxElbowAngleDeg, spec.simulationPreset, spec.slug]);

  // Tempo metronome timer
  useEffect(() => {
    if (!tempoActive) return;
    lastStepIdxRef.current = -1;
    const startMs = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = (performance.now() - startMs) / 1000;
      const where = tempoStepAt(tempoSteps, elapsed);
      setTempoElapsedSec(elapsed);
      if (where.done) {
        setTempoActive(false);
        return;
      }
      if (where.index !== lastStepIdxRef.current) {
        lastStepIdxRef.current = where.index;
        if (tempoSound && typeof window !== "undefined") {
          try {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext;
            if (AudioCtx) {
              const ctx = new AudioCtx();
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = "sine";
              osc.frequency.value = TEMPO_PHASE_FREQ[where.step.phase];
              gain.gain.setValueAtTime(0.06, ctx.currentTime);
              gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.13);
              window.setTimeout(() => void ctx.close(), 200);
            }
          } catch {
            // Audio unavailable in headless environments
          }
        }
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [tempoActive, tempoSound, tempoSteps]);

  const tempoState = tempoActive
    ? tempoStepAt(tempoSteps, tempoElapsedSec)
    : null;

  return (
    <div className="space-y-3">
      {/* Live Canvas2D Biomechanical Preview */}
      <div
        className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#06090F]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(51,65,85,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(51,65,85,0.18) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }}
      >
        <div className="absolute inset-x-0 top-[74%] h-0.5 bg-emerald-500/25" />
        <canvas
          ref={canvasRef}
          width={640}
          height={compact ? 260 : 320}
          className={`w-full ${compact ? "h-44" : "h-56 sm:h-64"} object-contain`}
        />

        <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
          <span className="rounded-lg border border-slate-700/80 bg-[#05070B]/85 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
            {phaseLabel}
          </span>
          <span className="rounded-lg border border-slate-700/80 bg-[#05070B]/85 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-300 tabular-nums">
            Elbow: {elbowAngleDeg}° (Target ≤ {spec.rules.bottomMaxElbowAngleDeg}°)
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            if (playing) {
              setLockedProgress(0.5);
              setPlaying(false);
            } else {
              setLockedProgress(null);
              setPlaying(true);
            }
          }}
          aria-label={playing ? "Pause demonstration" : "Play demonstration"}
          className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#05070B]/90 px-3 py-1.5 text-xs font-semibold text-white hover:border-emerald-500/60"
        >
          {playing ? (
            <>
              <Pause className="h-3.5 w-3.5 text-amber-400" /> Pause
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 text-emerald-400" /> Play Loop
            </>
          )}
        </button>
      </div>

      {/* Phase Scrub Buttons */}
      <div className="flex flex-wrap gap-1.5">
        {KEY_PHASES.map((p) => {
          const active = !playing && lockedProgress === p.progress;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPlaying(false);
                setLockedProgress(p.progress);
              }}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                active
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-[#080B11] text-slate-400 hover:text-slate-200"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Tempo Metronome Pacer (Adapted from OpenGym TempoGuide) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#080B11] px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2.5">
          <Timer className="h-4 w-4 text-cyan-400" />
          <div>
            <p className="font-semibold text-white">
              Tempo {activeTempo}{" "}
              <span className="font-mono text-[11px] text-slate-400">
                ({tut}s TUT for {targetReps} reps)
              </span>
            </p>
            {tempoState && !tempoState.done ? (
              <p className="text-[11px] font-semibold text-emerald-400">
                Rep {tempoState.step.rep}/{targetReps}:{" "}
                {TEMPO_PHASE_LABELS[tempoState.step.phase]} ({tempoState.secondsLeft}s)
              </p>
            ) : (
              <p className="text-[11px] text-slate-400">
                Lower · Bottom Pause · Press · Top Lockout
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTempoSound((s) => !s)}
            aria-label="Toggle tempo metronome audio"
            className={`rounded-lg border p-1.5 ${
              tempoSound
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-slate-800 bg-slate-900 text-slate-400"
            }`}
          >
            {tempoSound ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setTempoElapsedSec(0);
              setTempoActive((v) => !v);
            }}
            className={`rounded-lg px-3 py-1 text-[11px] font-bold ${
              tempoActive
                ? "bg-amber-500 text-slate-950"
                : "border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20"
            }`}
          >
            {tempoActive ? "Stop Pacer" : "Start Tempo Pacer"}
          </button>
        </div>
      </div>
    </div>
  );
}
