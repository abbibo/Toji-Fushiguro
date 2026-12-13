import {
  getCategorySpec,
  MuscleRegionSlug,
  PushUpCategorySlug,
} from "../pushup/categories";
import { WorkoutSessionDTO } from "../pushup/gamification";
import {
  PlanExerciseSlot,
  PlanWeekConfig,
  TrainingPlan,
  TrainingProgressState,
} from "./types";

export const PUSHUP_SKILL_LADDER: PushUpCategorySlug[] = [
  "incline",
  "knee",
  "standard",
  "wide",
  "narrow",
  "diamond",
  "decline",
  "pike",
  "archer",
  "explosive",
];

export const FORM_QUALITY_PROGRESSION_THRESHOLD = 75;
export const DENSITY_REST_STEP_SEC = 15;
export const DENSITY_MIN_REST_SEC = 45;

export interface ActiveWeekStatus {
  weekNumber: number;
  totalWeeks: number;
  weekConfig: PlanWeekConfig;
  isDeload: boolean;
}

export interface SlotPrescription {
  slotId: string;
  category: PushUpCategorySlug;
  targetSets: number;
  targetReps: number;
  targetRestSec: number;
  tempo: string;
  rpeTarget: number;
  kind: "baseline" | "advance_reps" | "tighten_rest" | "ladder_ready" | "hold_form" | "deload";
  rationale: string;
  readyForVariation: PushUpCategorySlug | null;
}

export function getSkillLadderNeighbors(slug: PushUpCategorySlug): {
  index: number;
  easier: PushUpCategorySlug | null;
  harder: PushUpCategorySlug | null;
} {
  const index = PUSHUP_SKILL_LADDER.indexOf(slug);
  if (index < 0) {
    return { index: -1, easier: null, harder: null };
  }
  return {
    index,
    easier: index > 0 ? PUSHUP_SKILL_LADDER[index - 1] : null,
    harder:
      index < PUSHUP_SKILL_LADDER.length - 1
        ? PUSHUP_SKILL_LADDER[index + 1]
        : null,
  };
}

export function resolveActiveWeek(
  plan: TrainingPlan,
  state: TrainingProgressState,
  now: Date = new Date()
): ActiveWeekStatus {
  const totalWeeks = Math.max(1, plan.weeks.length);
  let elapsedWeeks = 0;

  if (state.startedAtIso) {
    const startMs = Date.parse(`${state.startedAtIso}T00:00:00`);
    const nowMs = Date.UTC(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    if (Number.isFinite(startMs) && nowMs >= startMs) {
      elapsedWeeks = Math.floor((nowMs - startMs) / (7 * 86400000));
    }
  }

  const rawWeek = elapsedWeeks + 1 + (state.manualWeekOffset || 0);
  const clampedWeek = Math.max(
    1,
    ((Math.max(0, rawWeek - 1)) % totalWeeks) + 1
  );
  const weekConfig =
    plan.weeks.find((w) => w.weekNumber === clampedWeek) ?? plan.weeks[0];
  const isDeload =
    weekConfig.isDeload || state.deloadOverrideWeeks.includes(clampedWeek);

  return {
    weekNumber: clampedWeek,
    totalWeeks,
    weekConfig: {
      ...weekConfig,
      isDeload,
      setMultiplier: isDeload ? Math.min(weekConfig.setMultiplier, 0.6) : weekConfig.setMultiplier,
    },
    isDeload,
  };
}

function getRelevantSessionsForCategory(
  sessions: ReadonlyArray<WorkoutSessionDTO>,
  category: PushUpCategorySlug
): WorkoutSessionDTO[] {
  return sessions
    .filter(
      (s) =>
        !s.planContext?.isDeload &&
        ((s.categoryBreakdown[category] ?? 0) > 0 ||
          s.primaryCategory === category)
    )
    .sort(
      (a, b) =>
        new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
    );
}

/**
 * Computes the next set/rep/rest prescription for a plan exercise slot directly
 * from the athlete's verified session history and biomechanical form quality.
 */
export function computeSlotPrescription(
  slot: PlanExerciseSlot,
  weekConfig: PlanWeekConfig,
  sessions: ReadonlyArray<WorkoutSessionDTO>
): SlotPrescription {
  const baseSets = slot.isWarmup
    ? slot.sets
    : weekConfig.isDeload
    ? Math.max(1, Math.round(slot.sets * weekConfig.setMultiplier))
    : slot.sets;

  const baseReps = Math.min(
    slot.repsMax,
    Math.max(slot.repsMin, slot.repsMin + (weekConfig.isDeload ? 0 : weekConfig.repBonus))
  );

  const baseRest = Math.max(
    30,
    slot.restSec + (weekConfig.isDeload ? 15 : weekConfig.restDeltaSec)
  );

  if (slot.isWarmup || slot.progression === "fixed") {
    return {
      slotId: slot.id,
      category: slot.category,
      targetSets: baseSets,
      targetReps: slot.repsMin,
      targetRestSec: baseRest,
      tempo: slot.tempo,
      rpeTarget: slot.rpeTarget,
      kind: "baseline",
      rationale: "Fixed warm-up / technique priming block.",
      readyForVariation: null,
    };
  }

  if (weekConfig.isDeload || slot.progression === "deload") {
    return {
      slotId: slot.id,
      category: slot.category,
      targetSets: baseSets,
      targetReps: slot.repsMin,
      targetRestSec: Math.max(baseRest, slot.restSec + 15),
      tempo: slot.tempo,
      rpeTarget: Math.min(6.5, slot.rpeTarget),
      kind: "deload",
      rationale: `Deload week: -40% working sets (${baseSets}x${slot.repsMin}) to clear fatigue while preserving technique.`,
      readyForVariation: null,
    };
  }

  const history = getRelevantSessionsForCategory(sessions, slot.category);
  if (history.length === 0) {
    return {
      slotId: slot.id,
      category: slot.category,
      targetSets: baseSets,
      targetReps: baseReps,
      targetRestSec: baseRest,
      tempo: slot.tempo,
      rpeTarget: Math.max(slot.rpeTarget, weekConfig.rpeTarget),
      kind: "baseline",
      rationale: `Baseline week target (${baseSets}x${slot.repsMin}-${slot.repsMax}) — log one clean session to unlock automatic overload.`,
      readyForVariation: null,
    };
  }

  const recent = history[history.length - 1];
  const recentReps = recent.categoryBreakdown[slot.category] ?? recent.verifiedReps;
  const avgPerSetEstimate = Math.round(recentReps / Math.max(1, baseSets));

  // Form-integrity safety gate: never increase difficulty after poor form
  if (
    recent.avgFormQuality < FORM_QUALITY_PROGRESSION_THRESHOLD ||
    recent.rejectedReps >= 3
  ) {
    const safeReps = Math.max(
      slot.repsMin,
      Math.min(slot.repsMax, avgPerSetEstimate || slot.repsMin)
    );
    return {
      slotId: slot.id,
      category: slot.category,
      targetSets: baseSets,
      targetReps: safeReps,
      targetRestSec: baseRest,
      tempo: slot.tempo,
      rpeTarget: slot.rpeTarget,
      kind: "hold_form",
      rationale: `Last session scored ${recent.avgFormQuality}% form (${recent.rejectedReps} rejected) — holding at ${baseSets}x${safeReps} until >= ${FORM_QUALITY_PROGRESSION_THRESHOLD}% quality.`,
      readyForVariation: null,
    };
  }

  if (slot.progression === "density") {
    const cleanSessionsCount = history.filter(
      (s) =>
        s.avgFormQuality >= FORM_QUALITY_PROGRESSION_THRESHOLD &&
        (s.categoryBreakdown[slot.category] ?? 0) >= baseSets * slot.repsMin
    ).length;
    const minRest = slot.minRestSec ?? DENSITY_MIN_REST_SEC;
    const nextRest = Math.max(
      minRest,
      baseRest - cleanSessionsCount * DENSITY_REST_STEP_SEC
    );
    const tightened = nextRest < baseRest;
    return {
      slotId: slot.id,
      category: slot.category,
      targetSets: baseSets,
      targetReps: Math.min(slot.repsMax, Math.max(baseReps, avgPerSetEstimate)),
      targetRestSec: nextRest,
      tempo: slot.tempo,
      rpeTarget: Math.max(slot.rpeTarget, weekConfig.rpeTarget),
      kind: tightened ? "tighten_rest" : "advance_reps",
      rationale: tightened
        ? `Density overload: rest trimmed to ${nextRest}s (floor ${minRest}s) after ${cleanSessionsCount} clean session(s).`
        : `Clean ${recent.avgFormQuality}% form — hit ${slot.repsMax} reps to unlock shorter rest periods.`,
      readyForVariation: null,
    };
  }

  if (slot.progression === "skill_ladder") {
    const hitCeiling = avgPerSetEstimate >= slot.repsMax;
    const spec = getCategorySpec(slot.category);
    const nextVariation = spec.harderVariationSlug;
    if (hitCeiling && nextVariation) {
      const nextSpec = getCategorySpec(nextVariation);
      return {
        slotId: slot.id,
        category: slot.category,
        targetSets: baseSets,
        targetReps: slot.repsMax,
        targetRestSec: baseRest,
        tempo: slot.tempo,
        rpeTarget: Math.max(slot.rpeTarget, weekConfig.rpeTarget),
        kind: "ladder_ready",
        rationale: `Topped ${slot.repsMax} reps at ${recent.avgFormQuality}% form! Ready to graduate on Skill Ladder -> ${nextSpec.name}.`,
        readyForVariation: nextVariation,
      };
    }
  }

  // Double progression: advance reps inside [repsMin..repsMax] on clean form
  const nextReps = Math.min(
    slot.repsMax,
    Math.max(baseReps, avgPerSetEstimate + 1)
  );
  const spec = getCategorySpec(slot.category);
  const readyNext =
    avgPerSetEstimate >= slot.repsMax && spec.harderVariationSlug
      ? spec.harderVariationSlug
      : null;

  return {
    slotId: slot.id,
    category: slot.category,
    targetSets: baseSets,
    targetReps: nextReps,
    targetRestSec: baseRest,
    tempo: slot.tempo,
    rpeTarget: Math.max(slot.rpeTarget, weekConfig.rpeTarget),
    kind: readyNext ? "ladder_ready" : "advance_reps",
    rationale: readyNext
      ? `Mastered ${slot.repsMax} clean reps (${recent.avgFormQuality}% form) — consider progressing to ${getCategorySpec(readyNext).shortName}.`
      : `Clean ${recent.avgFormQuality}% form last session — progressing to ${baseSets}x${nextReps} reps.`,
    readyForVariation: readyNext,
  };
}

/**
 * Computes effective weekly working sets per upper-body muscle region across a plan,
 * adapted from OpenGym's loadOfWeeklyPlan() weighted muscle distribution model.
 */
export function computePlanMuscleVolume(
  plan: TrainingPlan
): Record<MuscleRegionSlug, number> {
  const totals: Record<MuscleRegionSlug, number> = {
    upper_chest: 0,
    mid_chest: 0,
    lower_chest: 0,
    front_delts: 0,
    triceps: 0,
    serratus: 0,
    core: 0,
  };

  for (const day of plan.days) {
    if (day.isRestDay) continue;
    for (const slot of day.exercises) {
      if (slot.isWarmup) continue;
      const spec = getCategorySpec(slot.category);
      for (const [region, weight] of Object.entries(spec.muscleWeights)) {
        if (typeof weight === "number" && region in totals) {
          totals[region as MuscleRegionSlug] = Number(
            (totals[region as MuscleRegionSlug] + slot.sets * weight).toFixed(1)
          );
        }
      }
    }
  }

  return totals;
}
