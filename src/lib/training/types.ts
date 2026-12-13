import { PushUpCategorySlug } from "../pushup/categories";

export type ProgressionPolicy =
  | "double"
  | "density"
  | "skill_ladder"
  | "deload"
  | "fixed";

export interface PlanExerciseSlot {
  id: string;
  category: PushUpCategorySlug;
  title: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
  minRestSec?: number;
  tempo: string;
  rpeTarget: number;
  progression: ProgressionPolicy;
  coachingNote: string;
  isWarmup?: boolean;
}

export interface TrainingDayPlan {
  id: string;
  /** 0 = Sunday .. 6 = Saturday (matches Date#getDay) */
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  weekdayLabel: string;
  isRestDay: boolean;
  title: string;
  focusArea: string;
  estimatedMinutes: number;
  notes: string;
  exercises: PlanExerciseSlot[];
}

export interface PlanWeekConfig {
  weekNumber: number;
  label: string;
  isDeload: boolean;
  setMultiplier: number;
  repBonus: number;
  restDeltaSec: number;
  rpeTarget: number;
  coachingBrief: string;
}

export interface TrainingPlan {
  id: string;
  name: string;
  subtitle: string;
  goal: "hypertrophy" | "strength" | "foundation" | "endurance" | "power";
  level: "Beginner" | "Intermediate" | "Advanced" | "All Levels";
  focusMuscles: string[];
  totalWeeks: number;
  daysPerWeek: number;
  sessionDurationMin: number;
  isFeaturedChestPlan?: boolean;
  isCustom?: boolean;
  description: string;
  progressionSummary: string;
  days: TrainingDayPlan[];
  weeks: PlanWeekConfig[];
}

export interface SessionPlanContext {
  planId: string;
  planName: string;
  dayId: string;
  dayTitle: string;
  weekNumber: number;
  isDeload: boolean;
  completedSlotIds: string[];
}

export interface TrainingProgressState {
  activePlanId: string | null;
  startedAtIso: string | null;
  manualWeekOffset: number;
  deloadOverrideWeeks: number[];
  customPlans: TrainingPlan[];
  /** Keyed by `${YYYY-MM-DD}:${planId}:${dayId}` -> sessionId */
  completedDayKeys: Record<string, string>;
}
