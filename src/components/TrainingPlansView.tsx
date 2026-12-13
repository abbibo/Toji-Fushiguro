"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarRange,
  Camera,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Info,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { ExerciseGuideModal } from "./ExerciseGuideModal";
import { MuscleFocusDiagram } from "./MuscleFocusDiagram";
import {
  getCategorySpec,
  PUSHUP_CATEGORIES,
  PushUpCategorySlug,
} from "@/lib/pushup/categories";
import {
  FEATURED_CHEST_PLAN_ID,
  makeDayCompletionKey,
  toPlanDateKey,
} from "@/lib/training/plans";
import {
  computePlanMuscleVolume,
  computeSlotPrescription,
  resolveActiveWeek,
} from "@/lib/training/progressionEngine";
import {
  PlanExerciseSlot,
  ProgressionPolicy,
  TrainingDayPlan,
  TrainingPlan,
} from "@/lib/training/types";

const WEEK_ORDER: Array<{ weekday: TrainingDayPlan["weekday"]; label: string }> = [
  { weekday: 1, label: "Monday" },
  { weekday: 2, label: "Tuesday" },
  { weekday: 3, label: "Wednesday" },
  { weekday: 4, label: "Thursday" },
  { weekday: 5, label: "Friday" },
  { weekday: 6, label: "Saturday" },
  { weekday: 0, label: "Sunday" },
];

export function TrainingPlansView() {
  const {
    clientNow,
    sessions,
    trainingState,
    allPlans,
    activePlan,
    todayPlanDay,
    activeWeekStatus,
    activatePlan,
    setWeekOffset,
    toggleDeloadWeek,
    saveCustomPlan,
    deleteCustomPlan,
  } = useApp();

  const [guideExercise, setGuideExercise] = useState<{
    slug: PushUpCategorySlug;
    title?: string;
    tempo?: string;
    reps?: number;
    restSec?: number;
  } | null>(null);

  const [showBuilder, setShowBuilder] = useState(false);
  const [customName, setCustomName] = useState("My Custom Chest & Push-Up Split");
  const [customDaysMask, setCustomDaysMask] = useState<number[]>([1, 3, 5]);
  const [customSlots, setCustomSlots] = useState<
    Array<{
      category: PushUpCategorySlug;
      sets: number;
      repsMin: number;
      repsMax: number;
      restSec: number;
      tempo: string;
      progression: ProgressionPolicy;
    }>
  >([
    {
      category: "decline",
      sets: 4,
      repsMin: 8,
      repsMax: 12,
      restSec: 120,
      tempo: "3-1-1-0",
      progression: "double",
    },
    {
      category: "wide",
      sets: 3,
      repsMin: 10,
      repsMax: 15,
      restSec: 90,
      tempo: "3-1-1-0",
      progression: "double",
    },
    {
      category: "diamond",
      sets: 3,
      repsMin: 8,
      repsMax: 12,
      restSec: 90,
      tempo: "2-1-1-0",
      progression: "double",
    },
  ]);

  const todayKey = clientNow ? toPlanDateKey(clientNow) : "";
  const todayWeekday = clientNow ? clientNow.getDay() : 1;

  const chestPlan = useMemo(
    () =>
      allPlans.find((p) => p.id === FEATURED_CHEST_PLAN_ID) ??
      allPlans[0] ??
      null,
    [allPlans]
  );

  const currentPlan = activePlan ?? chestPlan;
  const weekStatus =
    activeWeekStatus ??
    (currentPlan && clientNow
      ? resolveActiveWeek(currentPlan, trainingState, clientNow)
      : currentPlan
      ? {
          weekNumber: 1,
          totalWeeks: currentPlan.weeks.length,
          weekConfig: currentPlan.weeks[0],
          isDeload: currentPlan.weeks[0].isDeload,
        }
      : null);

  const weeklyMuscleVolume = useMemo(
    () => (currentPlan ? computePlanMuscleVolume(currentPlan) : null),
    [currentPlan]
  );

  const orderedDays = useMemo(() => {
    if (!currentPlan) return [];
    return WEEK_ORDER.map(
      ({ weekday }) =>
        currentPlan.days.find((d) => d.weekday === weekday) ?? null
    ).filter((d): d is TrainingDayPlan => d !== null);
  }, [currentPlan]);

  const previewTrainingDay = useMemo(() => {
    if (!currentPlan) return null;
    if (!todayPlanDay) {
      return orderedDays.find((d) => !d.isRestDay) ?? null;
    }
    if (!todayPlanDay.isRestDay) return todayPlanDay;
    const todayIdx = orderedDays.findIndex((d) => d.id === todayPlanDay.id);
    for (let offset = 1; offset <= orderedDays.length; offset++) {
      const candidate = orderedDays[(todayIdx + offset) % orderedDays.length];
      if (candidate && !candidate.isRestDay) return candidate;
    }
    return null;
  }, [currentPlan, orderedDays, todayPlanDay]);

  const handleCreateCustomPlan = (e: React.FormEvent) => {
    e.preventDefault();
    const days: TrainingDayPlan[] = WEEK_ORDER.map(({ weekday, label }) => {
      const isTraining = customDaysMask.includes(weekday);
      const exercises: PlanExerciseSlot[] = isTraining
        ? customSlots.map((slot, idx) => ({
            id: `custom-${weekday}-${idx + 1}`,
            category: slot.category,
            title: getCategorySpec(slot.category).name,
            sets: Math.max(1, Math.min(8, slot.sets)),
            repsMin: Math.max(1, slot.repsMin),
            repsMax: Math.max(slot.repsMin, slot.repsMax),
            restSec: Math.max(30, slot.restSec),
            tempo: slot.tempo || "2-1-1-0",
            rpeTarget: 8,
            progression: slot.progression,
            coachingNote: getCategorySpec(slot.category).coachingTips[0] ?? "",
          }))
        : [];
      return {
        id: `custom-day-${weekday}`,
        weekday,
        weekdayLabel: label,
        isRestDay: !isTraining,
        title: isTraining
          ? `Chest & Push-Up Session (${label})`
          : "Recovery & Mobility",
        focusArea: isTraining ? "Pectorals, Triceps & Core" : "Rest Day",
        estimatedMinutes: isTraining ? Math.max(20, exercises.length * 10) : 0,
        notes: isTraining
          ? "Custom structured push-up training day."
          : "Active recovery and stretching.",
        exercises,
      };
    });

    const newPlan: TrainingPlan = {
      id: `custom-plan-${Date.now()}`,
      name: customName.trim() || "Custom Chest Plan",
      subtitle: `4-Week Custom Split · ${customDaysMask.length} Days / Week`,
      goal: "hypertrophy",
      level: "All Levels",
      focusMuscles: ["Chest", "Triceps", "Anterior Deltoids", "Core"],
      totalWeeks: 4,
      daysPerWeek: Math.max(1, customDaysMask.length),
      sessionDurationMin: Math.max(20, customSlots.length * 10),
      isCustom: true,
      description:
        "Custom structured chest & push-up training plan with automatic form-gated progression and built-in Week 4 deload.",
      progressionSummary:
        "Advances reps cleanly within target bands when form quality >= 75%, with automatic Week 4 deload.",
      weeks: [
        {
          weekNumber: 1,
          label: "Week 1 · Foundation",
          isDeload: false,
          setMultiplier: 1,
          repBonus: 0,
          restDeltaSec: 0,
          rpeTarget: 7.5,
          coachingBrief: "Establish crisp form and full depth.",
        },
        {
          weekNumber: 2,
          label: "Week 2 · Volume Build",
          isDeload: false,
          setMultiplier: 1,
          repBonus: 1,
          restDeltaSec: 0,
          rpeTarget: 8,
          coachingBrief: "Add reps cleanly inside target range.",
        },
        {
          weekNumber: 3,
          label: "Week 3 · Peak Tension",
          isDeload: false,
          setMultiplier: 1,
          repBonus: 2,
          restDeltaSec: -10,
          rpeTarget: 8.5,
          coachingBrief: "Push top-end reps with controlled rest.",
        },
        {
          weekNumber: 4,
          label: "Week 4 · Deload",
          isDeload: true,
          setMultiplier: 0.6,
          repBonus: 0,
          restDeltaSec: 15,
          rpeTarget: 6.5,
          coachingBrief: "40% reduced working volume for recovery.",
        },
      ],
      days,
    };

    saveCustomPlan(newPlan);
    setShowBuilder(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            Structured Training Plans & Chest Blueprint
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Weekly splits with progressive overload, tempo pacing, rest periods, deload weeks, and step-by-step form demonstrations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowBuilder((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20"
        >
          <Plus className="h-4 w-4" />
          {showBuilder ? "Close Custom Builder" : "Create Custom Plan"}
        </button>
      </div>

      {/* Custom Plan Builder Drawer */}
      {showBuilder ? (
        <form
          onSubmit={handleCreateCustomPlan}
          className="rounded-3xl border border-cyan-500/40 bg-[#0D1219] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              Custom Chest & Push-Up Plan Builder
            </h2>
            <span className="text-xs text-cyan-300">Saved locally in IndexedDB</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-slate-300" htmlFor="cp-name">
                Plan Name
              </label>
              <input
                id="cp-name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <p className="text-xs text-slate-300">Training Days (Mon–Sun)</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {WEEK_ORDER.map((d) => {
                  const active = customDaysMask.includes(d.weekday);
                  return (
                    <button
                      key={d.weekday}
                      type="button"
                      onClick={() =>
                        setCustomDaysMask((prev) =>
                          prev.includes(d.weekday)
                            ? prev.filter((x) => x !== d.weekday)
                            : [...prev, d.weekday]
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        active
                          ? "bg-emerald-500 text-slate-950"
                          : "border border-slate-700 bg-[#080B11] text-slate-400"
                      }`}
                    >
                      {d.label.slice(0, 3)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Exercises in Training Days
              </p>
              <button
                type="button"
                onClick={() =>
                  setCustomSlots((prev) => [
                    ...prev,
                    {
                      category: "standard",
                      sets: 3,
                      repsMin: 10,
                      repsMax: 15,
                      restSec: 90,
                      tempo: "2-1-1-0",
                      progression: "double",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-emerald-300"
              >
                <Plus className="h-3.5 w-3.5" /> Add Exercise
              </button>
            </div>

            {customSlots.map((slot, idx) => (
              <div
                key={idx}
                className="grid gap-2.5 rounded-xl border border-slate-800 bg-[#080B11] p-3 sm:grid-cols-6 items-end text-xs"
              >
                <div className="sm:col-span-2">
                  <label className="block text-slate-400">Variation</label>
                  <select
                    value={slot.category}
                    onChange={(e) =>
                      setCustomSlots((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                category: e.target.value as PushUpCategorySlug,
                              }
                            : item
                        )
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0D1219] px-2.5 py-1.5 text-white"
                  >
                    {PUSHUP_CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400">Sets</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={slot.sets}
                    onChange={(e) =>
                      setCustomSlots((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, sets: Number(e.target.value) } : item
                        )
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0D1219] px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400">Target Reps</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={slot.repsMax}
                    onChange={(e) =>
                      setCustomSlots((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                repsMin: Math.max(1, Number(e.target.value) - 4),
                                repsMax: Number(e.target.value),
                              }
                            : item
                        )
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0D1219] px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400">Rest (sec)</label>
                  <input
                    type="number"
                    min={30}
                    max={240}
                    step={15}
                    value={slot.restSec}
                    onChange={(e) =>
                      setCustomSlots((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, restSec: Number(e.target.value) }
                            : item
                        )
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0D1219] px-2.5 py-1.5 text-white"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={customSlots.length <= 1}
                    onClick={() =>
                      setCustomSlots((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="Remove slot"
                    className="rounded-lg border border-slate-800 p-2 text-slate-400 hover:text-rose-400 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              Save & Activate Custom Plan
            </button>
          </div>
        </form>
      ) : null}

      {/* Active Plan & Today's Session Hero */}
      {currentPlan && weekStatus ? (
        <section className="rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-[#0F1826] via-[#0B1018] to-[#070A0F] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                  <Flame className="h-3.5 w-3.5" />
                  Active Plan · Week {weekStatus.weekNumber} of {weekStatus.totalWeeks}
                </span>
                {weekStatus.isDeload ? (
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
                    Deload Week (-40% sets)
                  </span>
                ) : null}
                {currentPlan.isFeaturedChestPlan ? (
                  <span className="rounded-full bg-cyan-500/15 px-2.5 py-1 text-xs font-semibold text-cyan-300">
                    Featured Chest Workout Plan
                  </span>
                ) : null}
              </div>

              <h2 className="text-xl font-extrabold text-white sm:text-2xl">
                {currentPlan.name}
              </h2>
              <p className="text-xs leading-relaxed text-slate-300">
                {weekStatus.weekConfig.coachingBrief}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => toggleDeloadWeek(weekStatus.weekNumber)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  weekStatus.isDeload
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                    : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {weekStatus.isDeload ? "Deload Active" : "Switch to Deload Week"}
              </button>
              <button
                type="button"
                onClick={() =>
                  setWeekOffset(
                    (trainingState.manualWeekOffset + 1) % currentPlan.totalWeeks
                  )
                }
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                Preview Next Week
              </button>
              <Link
                href={`/plans/${currentPlan.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                Full Breakdown <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Today's Scheduled Session Callout */}
          {todayPlanDay ? (
            <div className="rounded-2xl border border-slate-800 bg-[#080C12]/90 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                    Today ({todayPlanDay.weekdayLabel}) ·{" "}
                    {todayPlanDay.isRestDay ? "Recovery Day" : `${todayPlanDay.estimatedMinutes} min`}
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-white">
                    {todayPlanDay.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {todayPlanDay.notes}
                  </p>
                </div>

                {!todayPlanDay.isRestDay ? (
                  <Link
                    href={`/track?planId=${currentPlan.id}&dayId=${todayPlanDay.id}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
                  >
                    <Camera className="h-4 w-4" /> Start Today&apos;s Guided Workout
                  </Link>
                ) : (
                  <Link
                    href="/track"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    Optional Freestyle Tracking
                  </Link>
                )}
              </div>

              {previewTrainingDay && previewTrainingDay.exercises.length > 0 ? (
                <div className="mt-4 space-y-2.5">
                  {todayPlanDay.isRestDay ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                      <p className="text-xs font-semibold text-emerald-300">
                        Up Next · {previewTrainingDay.weekdayLabel}: {previewTrainingDay.title}
                      </p>
                      <Link
                        href={`/track?planId=${currentPlan.id}&dayId=${previewTrainingDay.id}`}
                        className="text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                      >
                        Train {previewTrainingDay.weekdayLabel} Session Early →
                      </Link>
                    </div>
                  ) : null}
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {previewTrainingDay.exercises.map((slot) => {
                      const rx = computeSlotPrescription(
                        slot,
                        weekStatus.weekConfig,
                        sessions
                      );
                      const spec = getCategorySpec(slot.category);
                      return (
                        <div
                          key={slot.id}
                          className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0D1219] p-3 text-xs"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-bold text-white">
                                {slot.title}
                              </span>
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
                                aria-label={`View form guide for ${slot.title}`}
                                className="rounded-md p-1 text-cyan-400 hover:bg-slate-800"
                              >
                                <Info className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className="mt-1 font-mono text-[11px] font-semibold text-emerald-400 tabular-nums">
                              {rx.targetSets} sets × {rx.targetReps} reps · {rx.targetRestSec}s rest
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              Tempo {rx.tempo} · RPE {rx.rpeTarget}
                            </p>
                          </div>
                          <p className="mt-2 border-t border-slate-800/80 pt-2 text-[10px] text-slate-400">
                            {spec.shortName}: {rx.rationale}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Weekly Schedule Strip (Mon-Sun) + Plan Muscle Load */}
      {currentPlan && weekStatus ? (
        <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
          <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">
                  Weekly Schedule (Mon–Sun)
                </h2>
                <p className="text-xs text-slate-400">
                  {currentPlan.daysPerWeek} structured training days ·{" "}
                  {7 - currentPlan.daysPerWeek} recovery days
                </p>
              </div>
              <CalendarRange className="h-4 w-4 text-emerald-400" />
            </div>

            <div className="space-y-2.5">
              {orderedDays.map((day) => {
                const isToday = day.weekday === todayWeekday;
                const doneKey = todayKey
                  ? makeDayCompletionKey(todayKey, currentPlan.id, day.id)
                  : "";
                const isCompletedToday = Boolean(
                  doneKey && trainingState.completedDayKeys[doneKey]
                );
                const totalSets = day.exercises.reduce(
                  (sum, e) => sum + e.sets,
                  0
                );

                return (
                  <div
                    key={day.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                      isToday
                        ? "border-emerald-500/50 bg-emerald-950/15"
                        : "border-slate-800 bg-[#080B11]"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-300">
                          {day.weekdayLabel.slice(0, 3).toUpperCase()}
                        </span>
                        <span className="font-bold text-white">{day.title}</span>
                        {isToday ? (
                          <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                            Today
                          </span>
                        ) : null}
                        {isCompletedToday ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                            <CheckCircle2 className="h-3 w-3" /> Logged Today
                          </span>
                        ) : null}
                      </div>

                      {day.isRestDay ? (
                        <p className="text-[11px] text-slate-400">
                          Rest & Mobility · {day.notes}
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span>
                            {day.exercises.length} exercises · {totalSets} sets ·{" "}
                            {day.estimatedMinutes} min
                          </span>
                          <span>·</span>
                          <span className="text-slate-300">
                            {day.exercises
                              .filter((e) => !e.isWarmup)
                              .map((e) => getCategorySpec(e.category).shortName)
                              .join(" / ")}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {!day.isRestDay ? (
                        <>
                          <Link
                            href={`/plans/${currentPlan.id}?day=${day.id}`}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-800"
                          >
                            Exercises
                          </Link>
                          <Link
                            href={`/track?planId=${currentPlan.id}&dayId=${day.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-emerald-400"
                          >
                            <Camera className="h-3.5 w-3.5" /> Train
                          </Link>
                        </>
                      ) : (
                        <span className="rounded-lg border border-slate-800 px-2.5 py-1 text-[11px] text-slate-500">
                          Rest Day
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Weekly Muscle Focus Volume */}
          {weeklyMuscleVolume ? (
            <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white">
                    Weekly Muscle Volume Map
                  </h2>
                  <p className="text-xs text-slate-400">
                    Effective working sets across all training days
                  </p>
                </div>
                <Layers className="h-4 w-4 text-cyan-400" />
              </div>

              <MuscleFocusDiagram
                weights={weeklyMuscleVolume}
                mode="weekly_sets"
              />

              <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3 text-xs text-slate-300">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" /> Form-Gated Overload
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {currentPlan.progressionSummary}
                </p>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* All Training Plans Catalogue */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">
            All Training Programmes ({allPlans.length})
          </h2>
          <span className="text-xs text-slate-400">
            Select a plan to schedule your week
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {allPlans.map((plan) => {
            const isActive = currentPlan?.id === plan.id;
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                  isActive
                    ? "border-emerald-500/50 bg-emerald-950/10"
                    : "border-slate-800 bg-[#0D1219]"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {plan.isFeaturedChestPlan ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                          <Sparkles className="h-3 w-3" /> Chest Focus
                        </span>
                      ) : null}
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                        {plan.level}
                      </span>
                    </div>
                    {isActive ? (
                      <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                        Active
                      </span>
                    ) : null}
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-white">
                      {plan.name}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {plan.subtitle}
                    </p>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-300">
                    {plan.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {plan.focusMuscles.map((m) => (
                      <span
                        key={m}
                        className="rounded-md border border-slate-800 bg-[#080B11] px-2 py-0.5 text-[10px] text-slate-300"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-5 space-y-3 border-t border-slate-800/80 pt-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Dumbbell className="h-3.5 w-3.5 text-emerald-400" />
                      {plan.daysPerWeek} days / wk
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-cyan-400" />
                      ~{plan.sessionDurationMin} min · {plan.totalWeeks} wks
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isActive ? (
                      <button
                        type="button"
                        onClick={() => activatePlan(plan.id)}
                        className="flex-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        Activate Plan
                      </button>
                    ) : null}
                    <Link
                      href={`/plans/${plan.id}`}
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-center text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Inspect Schedule
                    </Link>
                    {plan.isCustom ? (
                      <button
                        type="button"
                        onClick={() => deleteCustomPlan(plan.id)}
                        aria-label={`Delete ${plan.name}`}
                        className="rounded-xl border border-rose-500/30 p-2 text-rose-400 hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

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
