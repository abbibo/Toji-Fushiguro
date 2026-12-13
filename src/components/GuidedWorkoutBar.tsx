"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  SkipForward,
  Sparkles,
  Timer,
} from "lucide-react";
import { getCategorySpec, PushUpCategorySlug } from "@/lib/pushup/categories";
import { SlotPrescription } from "@/lib/training/progressionEngine";
import { PlanExerciseSlot, TrainingDayPlan, TrainingPlan } from "@/lib/training/types";
import { SimulationPreset } from "@/lib/vision/poseSimulator";

interface GuidedWorkoutBarProps {
  plan: TrainingPlan;
  day: TrainingDayPlan;
  weekNumber: number;
  isDeload: boolean;
  prescriptions: SlotPrescription[];
  activeExIdx: number;
  activeSetIdx: number;
  completedSetsMap: Record<string, boolean[]>;
  repsInCurrentSet: number;
  mode: "camera" | "simulator";
  onSelectExercise: (idx: number) => void;
  onSelectSet: (setIdx: number) => void;
  onCompleteCurrentSet: () => void;
  onOpenGuide: (slot: PlanExerciseSlot, rx: SlotPrescription) => void;
  onSyncSimulator: (preset: SimulationPreset) => void;
  onPlayRestEndChime: () => void;
}

export function GuidedWorkoutBar({
  plan,
  day,
  weekNumber,
  isDeload,
  prescriptions,
  activeExIdx,
  activeSetIdx,
  completedSetsMap,
  repsInCurrentSet,
  mode,
  onSelectExercise,
  onSelectSet,
  onCompleteCurrentSet,
  onOpenGuide,
  onSyncSimulator,
  onPlayRestEndChime,
}: GuidedWorkoutBarProps) {
  const slot = day.exercises[activeExIdx];
  const rx = prescriptions[activeExIdx];

  const [restSecondsLeft, setRestSecondsLeft] = useState<number>(0);
  const [restTotalSeconds, setRestTotalSeconds] = useState<number>(0);

  useEffect(() => {
    if (restSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setRestSecondsLeft((prev) => {
        if (prev <= 1) {
          onPlayRestEndChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restSecondsLeft, onPlayRestEndChime]);

  if (!slot || !rx) return null;

  const spec = getCategorySpec(slot.category as PushUpCategorySlug);
  const setFlags =
    completedSetsMap[slot.id] ??
    Array.from({ length: rx.targetSets }, () => false);
  const completedCount = setFlags.filter(Boolean).length;
  const setTargetHit = repsInCurrentSet >= rx.targetReps;

  const handleCompleteAndRest = () => {
    const isLastSetOfExercise = activeSetIdx >= rx.targetSets - 1;
    const isLastExercise = activeExIdx >= day.exercises.length - 1;
    onCompleteCurrentSet();
    if (!(isLastSetOfExercise && isLastExercise) && rx.targetRestSec > 0) {
      setRestTotalSeconds(rx.targetRestSec);
      setRestSecondsLeft(rx.targetRestSec);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 pt-3">
      <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-[#0C1722] via-[#0A111A] to-[#080C12] p-3.5 sm:p-4 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Exercise & Set Context */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-bold text-emerald-300">
                {plan.name} · Wk {weekNumber}
                {isDeload ? " (Deload)" : ""}
              </span>
              <span className="font-mono text-slate-400">
                {day.weekdayLabel} · Ex {activeExIdx + 1}/{day.exercises.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: spec.accentHex }}
              />
              <h2 className="text-sm font-extrabold text-white sm:text-base">
                {slot.title}
              </h2>
              <span className="rounded-lg border border-slate-700 bg-[#080B11] px-2 py-0.5 font-mono text-xs font-bold text-cyan-300 tabular-nums">
                Set {activeSetIdx + 1}/{rx.targetSets} · {repsInCurrentSet}/{rx.targetReps} reps
              </span>
              <span className="rounded-lg border border-slate-800 bg-[#080B11] px-2 py-0.5 font-mono text-[11px] text-slate-300">
                Tempo {rx.tempo} · Rest {rx.targetRestSec}s
              </span>
            </div>
          </div>

          {/* Interactive Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenGuide(slot, rx)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
            >
              <Info className="h-3.5 w-3.5" /> Form Guide
            </button>

            {mode === "simulator" ? (
              <button
                type="button"
                onClick={() => onSyncSimulator(spec.simulationPreset)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" /> Match Sim
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleCompleteAndRest}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                setTargetHit
                  ? "bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25 hover:bg-emerald-400"
                  : "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Complete Set {activeSetIdx + 1}
            </button>
          </div>
        </div>

        {/* Bottom Strip: Set Dots + Exercise Navigation + Live Rest Timer */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400">Sets:</span>
              {setFlags.map((done, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onSelectSet(i)}
                  aria-label={`Select set ${i + 1}`}
                  className={`h-6 min-w-6 rounded-md px-1.5 font-mono text-[11px] font-bold transition ${
                    i === activeSetIdx
                      ? "border border-emerald-400 bg-emerald-500/25 text-white"
                      : done
                      ? "bg-emerald-500/20 text-emerald-400"
                      : "border border-slate-800 bg-[#080B11] text-slate-400"
                  }`}
                >
                  {done ? "✓" : i + 1}
                </button>
              ))}
              <span className="ml-1 text-[11px] text-slate-400 tabular-nums">
                ({completedCount}/{rx.targetSets} done)
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={activeExIdx <= 0}
                onClick={() => onSelectExercise(activeExIdx - 1)}
                aria-label="Previous exercise"
                className="rounded-lg border border-slate-800 bg-[#080B11] p-1 text-slate-300 hover:text-white disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={activeExIdx >= day.exercises.length - 1}
                onClick={() => onSelectExercise(activeExIdx + 1)}
                aria-label="Next exercise"
                className="rounded-lg border border-slate-800 bg-[#080B11] p-1 text-slate-300 hover:text-white disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Active Rest Timer Banner (Adapted from OpenGym RestAlert) */}
          {restSecondsLeft > 0 ? (
            <div
              role="timer"
              aria-live="polite"
              className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-1.5"
            >
              <Timer className="h-4 w-4 text-amber-400" />
              <span className="font-mono text-sm font-black text-amber-300 tabular-nums">
                Rest {formatTimer(restSecondsLeft)}
              </span>
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((restSecondsLeft / Math.max(1, restTotalSeconds)) * 100)
                    )}%`,
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => setRestSecondsLeft((s) => Math.max(1, s - 15))}
                className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-200 hover:bg-slate-800"
              >
                -15s
              </button>
              <button
                type="button"
                onClick={() => setRestSecondsLeft((s) => s + 15)}
                className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-200 hover:bg-slate-800"
              >
                +15s
              </button>
              <button
                type="button"
                onClick={() => setRestSecondsLeft(0)}
                className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950"
              >
                <SkipForward className="h-3 w-3" /> Skip
              </button>
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              {slot.coachingNote}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
