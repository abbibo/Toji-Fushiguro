"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Info,
  Play,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { ExerciseGuideModal } from "./ExerciseGuideModal";
import { MuscleFocusDiagram } from "./MuscleFocusDiagram";
import { getCategorySpec, PushUpCategorySlug } from "@/lib/pushup/categories";
import { getTrainingPlanById } from "@/lib/training/plans";
import {
  computePlanMuscleVolume,
  computeSlotPrescription,
} from "@/lib/training/progressionEngine";
import { timeUnderTensionSec } from "@/lib/training/tempo";
import { TrainingDayPlan } from "@/lib/training/types";

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function PlanDetailView() {
  const params = useParams<{ planId: string }>();
  const searchParams = useSearchParams();
  const requestedDayId = searchParams.get("day");

  const {
    sessions,
    trainingState,
    activePlan,
    activatePlan,
  } = useApp();

  const plan = getTrainingPlanById(params.planId, trainingState.customPlans);
  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(1);
  const [guideExercise, setGuideExercise] = useState<{
    slug: PushUpCategorySlug;
    title?: string;
    tempo?: string;
    reps?: number;
    restSec?: number;
  } | null>(null);

  const orderedDays = useMemo(() => {
    if (!plan) return [];
    const sorted = WEEK_ORDER.map(
      (wd) => plan.days.find((d) => d.weekday === wd) ?? null
    ).filter((d): d is TrainingDayPlan => d !== null);
    if (!requestedDayId) return sorted;
    return [
      ...sorted.filter((d) => d.id === requestedDayId),
      ...sorted.filter((d) => d.id !== requestedDayId),
    ];
  }, [plan, requestedDayId]);

  const weeklyMuscleVolume = useMemo(
    () => (plan ? computePlanMuscleVolume(plan) : null),
    [plan]
  );

  if (!plan) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-[#0D1219] p-8 text-center">
        <h1 className="text-xl font-bold text-white">Training plan not found</h1>
        <p className="mt-2 text-sm text-slate-400">
          This custom plan may have been removed from local IndexedDB storage.
        </p>
        <Link
          href="/plans"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
        >
          Back to Training Plans
        </Link>
      </div>
    );
  }

  const weekConfig =
    plan.weeks.find((w) => w.weekNumber === selectedWeekNum) ?? plan.weeks[0];
  const isActive = activePlan?.id === plan.id;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <Link
            href="/plans"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Training Plans
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-white">{plan.name}</h1>
            {plan.isFeaturedChestPlan ? (
              <span className="rounded-lg bg-cyan-500/20 px-2.5 py-0.5 text-xs font-bold text-cyan-300">
                Complete Chest Plan
              </span>
            ) : null}
            <span className="rounded-lg bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-300">
              {plan.level}
            </span>
          </div>
          <p className="text-sm text-slate-300">{plan.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isActive ? (
            <button
              type="button"
              onClick={() => activatePlan(plan.id)}
              className="rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
            >
              Set as Active Plan
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> Active Schedule
            </span>
          )}
        </div>
      </div>

      {/* Week Selector & Progression Brief */}
      <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Multi-Week Progression & Deload Cycle
            </h2>
            <p className="text-xs text-slate-400">{plan.progressionSummary}</p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {plan.weeks.map((wk) => {
              const selected = wk.weekNumber === weekConfig.weekNumber;
              return (
                <button
                  key={wk.weekNumber}
                  type="button"
                  onClick={() => setSelectedWeekNum(wk.weekNumber)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    selected
                      ? wk.isDeload
                        ? "border-amber-400 bg-amber-500/20 text-amber-200"
                        : "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-slate-800 bg-[#080B11] text-slate-400 hover:text-white"
                  }`}
                >
                  Week {wk.weekNumber}
                  {wk.isDeload ? " (Deload)" : ""}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className={`rounded-xl border p-3.5 text-xs ${
            weekConfig.isDeload
              ? "border-amber-500/40 bg-amber-950/20 text-amber-100"
              : "border-slate-800 bg-[#080B11] text-slate-200"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">{weekConfig.label}</span>
            <span className="font-mono text-[11px] text-cyan-300">
              Target RPE {weekConfig.rpeTarget} ·{" "}
              {weekConfig.isDeload
                ? "40% fewer working sets"
                : `+${weekConfig.repBonus} rep progression bias`}
            </span>
          </div>
          <p className="mt-1 text-slate-300">{weekConfig.coachingBrief}</p>
        </div>
      </section>

      {/* Weekly Muscle Distribution Overview */}
      {weeklyMuscleVolume ? (
        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              Weekly Target Muscle Distribution
            </h2>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <MuscleFocusDiagram weights={weeklyMuscleVolume} mode="weekly_sets" />
        </section>
      ) : null}

      {/* Day-by-Day Detailed Sessions */}
      <div className="space-y-4">
        {orderedDays.map((day) => (
          <section
            key={day.id}
            className={`rounded-2xl border p-5 space-y-4 ${
              requestedDayId === day.id
                ? "border-emerald-500/50 bg-[#0E1621]"
                : "border-slate-800 bg-[#0D1219]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-cyan-300">
                    {day.weekdayLabel}
                  </span>
                  <h3 className="text-base font-bold text-white">{day.title}</h3>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {day.focusArea}
                  {!day.isRestDay ? ` · ~${day.estimatedMinutes} min` : ""} —{" "}
                  {day.notes}
                </p>
              </div>

              {!day.isRestDay ? (
                <Link
                  href={`/track?planId=${plan.id}&dayId=${day.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Camera className="h-3.5 w-3.5" /> Train This Day
                </Link>
              ) : null}
            </div>

            {day.isRestDay ? (
              <p className="text-xs text-slate-400">
                Scheduled recovery day — prioritize sleep, hydration, and shoulder mobility so progressive chest volume stays clean.
              </p>
            ) : (
              <div className="space-y-2.5">
                {day.exercises.map((slot, idx) => {
                  const rx = computeSlotPrescription(slot, weekConfig, sessions);
                  const spec = getCategorySpec(slot.category);
                  const tut = timeUnderTensionSec(rx.tempo, rx.targetReps);

                  return (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-slate-800 bg-[#080B11] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-slate-500">
                              {idx + 1}.
                            </span>
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: spec.accentHex }}
                            />
                            <h4 className="text-sm font-bold text-white">
                              {slot.title}
                            </h4>
                            {slot.isWarmup ? (
                              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                                Warm-Up
                              </span>
                            ) : (
                              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-cyan-300">
                                {slot.progression.replace("_", " ")}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400">
                            {slot.coachingNote}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              setGuideExercise({
                                slug: slot.category,
                                title: slot.title,
                                tempo: rx.tempo,
                                reps: rx.targetReps,
                                restSec: rx.targetRestSec,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 font-semibold text-cyan-300 hover:bg-cyan-500/20"
                          >
                            <Info className="h-3.5 w-3.5" /> Form & Demo
                          </button>
                          <Link
                            href={`/categories/${slot.category}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-300 hover:text-white"
                          >
                            <Play className="h-3 w-3" /> Rules
                          </Link>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-4 text-xs">
                        <div className="rounded-lg border border-slate-800/80 bg-[#0D1219] px-3 py-2">
                          <span className="text-[11px] text-slate-400">Volume</span>
                          <p className="font-mono font-bold text-emerald-400 tabular-nums">
                            {rx.targetSets} sets × {rx.targetReps} reps
                            {slot.repsMax > slot.repsMin
                              ? ` (band ${slot.repsMin}-${slot.repsMax})`
                              : ""}
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-800/80 bg-[#0D1219] px-3 py-2">
                          <span className="text-[11px] text-slate-400">Rest Period</span>
                          <p className="inline-flex items-center gap-1 font-mono font-bold text-white tabular-nums">
                            <Clock className="h-3 w-3 text-cyan-400" />
                            {rx.targetRestSec}s between sets
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-800/80 bg-[#0D1219] px-3 py-2">
                          <span className="text-[11px] text-slate-400">Tempo & TUT</span>
                          <p className="font-mono font-bold text-white tabular-nums">
                            {rx.tempo} ({tut}s / set)
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-800/80 bg-[#0D1219] px-3 py-2">
                          <span className="text-[11px] text-slate-400">Progression</span>
                          <p className="inline-flex items-center gap-1 font-semibold text-cyan-300">
                            <TrendingUp className="h-3 w-3" /> RPE {rx.rpeTarget}
                          </p>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-400">
                        <strong className="text-slate-300">Derived Target Rationale:</strong>{" "}
                        {rx.rationale}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>

      {guideExercise ? (
        <ExerciseGuideModal
          slug={guideExercise.slug}
          titleOverride={guideExercise.title}
          tempo={guideExercise.tempo}
          targetReps={guideExercise.reps}
          restSec={guideExercise.restSec}
          onClose={() => setGuideExercise(null)}
        />
      ) : null}
    </div>
  );
}
