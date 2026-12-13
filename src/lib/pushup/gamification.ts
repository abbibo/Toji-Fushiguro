import {
  getCategorySpec,
  PUSHUP_CATEGORIES,
  PushUpCategorySlug,
} from "./categories";
import type { SessionPlanContext } from "../training/types";

export type PowerTierName =
  | "Beginner"
  | "Bronze"
  | "Silver"
  | "Gold"
  | "Platinum"
  | "Diamond"
  | "Master"
  | "Elite"
  | "Legend";

export interface PowerTierDefinition {
  name: PowerTierName;
  minScore: number;
  maxScore: number | null;
  colorHex: string;
  badgeText: string;
}

export const POWER_TIERS: PowerTierDefinition[] = [
  { name: "Beginner", minScore: 0, maxScore: 499, colorHex: "#94A3B8", badgeText: "TIER I" },
  { name: "Bronze", minScore: 500, maxScore: 1499, colorHex: "#D97706", badgeText: "TIER II" },
  { name: "Silver", minScore: 1500, maxScore: 3499, colorHex: "#E2E8F0", badgeText: "TIER III" },
  { name: "Gold", minScore: 3500, maxScore: 7499, colorHex: "#FACC15", badgeText: "TIER IV" },
  { name: "Platinum", minScore: 7500, maxScore: 14999, colorHex: "#22D3EE", badgeText: "TIER V" },
  { name: "Diamond", minScore: 15000, maxScore: 27499, colorHex: "#60A5FA", badgeText: "TIER VI" },
  { name: "Master", minScore: 27500, maxScore: 44999, colorHex: "#A855F7", badgeText: "TIER VII" },
  { name: "Elite", minScore: 45000, maxScore: 74999, colorHex: "#F43F5E", badgeText: "TIER VIII" },
  { name: "Legend", minScore: 75000, maxScore: null, colorHex: "#10B981", badgeText: "TIER IX" },
];

export interface RepRecordDTO {
  id: string;
  repNumber: number;
  category: PushUpCategorySlug;
  isValid: boolean;
  rejectionReason: string | null;
  correctiveTip: string | null;
  formQualityScore: number;
  minElbowAngleDeg: number;
  avgPlankAngleDeg: number | null;
  classificationConfidence: number;
  durationMs: number;
}

export interface WorkoutSessionDTO {
  id: string;
  startedAt: string; // ISO
  endedAt: string; // ISO
  verifiedReps: number;
  rejectedReps: number;
  avgFormQuality: number;
  xpEarned: number;
  primaryCategory: PushUpCategorySlug;
  categoryBreakdown: Partial<Record<PushUpCategorySlug, number>>;
  reps: RepRecordDTO[];
  source: "camera" | "simulator";
  planContext?: SessionPlanContext;
}

export interface TierProgress {
  currentTier: PowerTierDefinition;
  nextTier: PowerTierDefinition | null;
  powerScore: number;
  progressPercent: number;
  pointsToNext: number;
}

/**
 * Deterministic XP per verified repetition with anti-farming daily diminishing curve.
 */
export function calculateRepXp(
  category: PushUpCategorySlug,
  qualityScore: number,
  verifiedRepsTodaySoFar = 0
): number {
  const mult = getCategorySpec(category).xpMultiplier;
  const clampedQ = Math.max(0, Math.min(100, qualityScore));
  const baseXp = 10 * mult * (0.65 + 0.55 * (clampedQ / 100));

  let antiFarmFactor = 1.0;
  if (verifiedRepsTodaySoFar >= 500) {
    antiFarmFactor = 0.1;
  } else if (verifiedRepsTodaySoFar >= 250) {
    antiFarmFactor = 0.5;
  }

  return Math.max(1, Math.round(baseXp * antiFarmFactor));
}

export function calculatePowerScore(params: {
  totalXp: number;
  activeStreakDays: number;
  avgFormQuality: number;
  completedAchievements: number;
}): number {
  const streakBonus = 1 + 0.015 * Math.min(30, Math.max(0, params.activeStreakDays));
  const qualityBonus = 0.85 + 0.25 * (Math.max(0, Math.min(100, params.avgFormQuality)) / 100);
  const achievementPoints = 150 * Math.max(0, params.completedAchievements);
  return Math.round(params.totalXp * streakBonus * qualityBonus + achievementPoints);
}

export function resolvePowerTier(powerScore: number): TierProgress {
  let current = POWER_TIERS[0];
  let next: PowerTierDefinition | null = POWER_TIERS[1];

  for (let i = 0; i < POWER_TIERS.length; i++) {
    const tier = POWER_TIERS[i];
    if (powerScore >= tier.minScore && (tier.maxScore === null || powerScore <= tier.maxScore)) {
      current = tier;
      next = POWER_TIERS[i + 1] ?? null;
      break;
    }
  }

  if (!next) {
    return {
      currentTier: current,
      nextTier: null,
      powerScore,
      progressPercent: 100,
      pointsToNext: 0,
    };
  }

  const span = Math.max(1, next.minScore - current.minScore);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round(((powerScore - current.minScore) / span) * 100))
  );

  return {
    currentTier: current,
    nextTier: next,
    powerScore,
    progressPercent,
    pointsToNext: Math.max(0, next.minScore - powerScore),
  };
}

export type AchievementStatus = "locked" | "in_progress" | "completed";

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  scope: "global" | PushUpCategorySlug;
  target: number;
  current: number;
  progressPercent: number;
  status: AchievementStatus;
  xpBonus: number;
}

const CATEGORY_MILESTONES = [10, 20, 50, 100, 250, 500, 1000] as const;

export function evaluateAchievements(
  sessions: ReadonlyArray<WorkoutSessionDTO>,
  streaks: { currentStreak: number; longestStreak: number }
): AchievementItem[] {
  const categoryTotals: Record<PushUpCategorySlug, number> = {
    standard: 0,
    wide: 0,
    narrow: 0,
    diamond: 0,
    incline: 0,
    decline: 0,
    knee: 0,
    archer: 0,
    pike: 0,
    explosive: 0,
  };

  let totalVerified = 0;
  let bestSessionReps = 0;
  let maxConsecutivePerfectReps = 0;
  let runningPerfectStreak = 0;

  for (const session of sessions) {
    totalVerified += session.verifiedReps;
    if (session.verifiedReps > bestSessionReps) {
      bestSessionReps = session.verifiedReps;
    }
    for (const [slug, count] of Object.entries(session.categoryBreakdown)) {
      if (slug in categoryTotals && typeof count === "number") {
        categoryTotals[slug as PushUpCategorySlug] += count;
      }
    }
    for (const rep of session.reps) {
      if (rep.isValid && rep.formQualityScore >= 90) {
        runningPerfectStreak += 1;
        if (runningPerfectStreak > maxConsecutivePerfectReps) {
          maxConsecutivePerfectReps = runningPerfectStreak;
        }
      } else if (rep.isValid) {
        runningPerfectStreak = 0;
      }
    }
  }

  const distinctCategoriesWith5Plus = Object.values(categoryTotals).filter(
    (c) => c >= 5
  ).length;

  const makeItem = (
    id: string,
    title: string,
    description: string,
    scope: "global" | PushUpCategorySlug,
    current: number,
    target: number,
    xpBonus: number
  ): AchievementItem => {
    const progressPercent = Math.min(100, Math.round((current / target) * 100));
    const status: AchievementStatus =
      current >= target ? "completed" : current > 0 ? "in_progress" : "locked";
    return {
      id,
      title,
      description,
      scope,
      target,
      current: Math.min(current, target),
      progressPercent,
      status,
      xpBonus,
    };
  };

  const items: AchievementItem[] = [
    makeItem(
      "global-first-session",
      "First Successful Session",
      "Complete your first camera-verified push-up workout.",
      "global",
      sessions.some((s) => s.verifiedReps >= 1) ? 1 : 0,
      1,
      100
    ),
    makeItem(
      "global-streak-7",
      "7-Day Consistency",
      "Log verified push-ups on 7 consecutive calendar days.",
      "global",
      Math.max(streaks.currentStreak, streaks.longestStreak),
      7,
      250
    ),
    makeItem(
      "global-streak-30",
      "30-Day Consistency",
      "Maintain a 30-day verified daily training streak.",
      "global",
      Math.max(streaks.currentStreak, streaks.longestStreak),
      30,
      1000
    ),
    makeItem(
      "global-personal-best",
      "Personal Best",
      "Log at least 25 verified reps in a single session.",
      "global",
      bestSessionReps,
      25,
      200
    ),
    makeItem(
      "global-perfect-form-streak",
      "Perfect Form Streak",
      "Perform 10 consecutive verified reps scoring >= 90% form quality.",
      "global",
      maxConsecutivePerfectReps,
      10,
      300
    ),
    makeItem(
      "global-variety-master",
      "Push-Up Variety Master",
      "Complete at least 5 verified reps in 5 different categories.",
      "global",
      distinctCategoriesWith5Plus,
      5,
      400
    ),
    makeItem(
      "global-1000-total",
      "Total 1,000 Verified Push-Ups",
      "Accumulate 1,000 verified repetitions across all categories.",
      "global",
      totalVerified,
      1000,
      1500
    ),
  ];

  for (const cat of PUSHUP_CATEGORIES) {
    const count = categoryTotals[cat.slug];
    for (const milestone of CATEGORY_MILESTONES) {
      items.push(
        makeItem(
          `cat-${cat.slug}-${milestone}`,
          `${cat.shortName}: ${milestone.toLocaleString()} Reps`,
          `Complete ${milestone.toLocaleString()} verified ${cat.name} repetitions.`,
          cat.slug,
          count,
          milestone,
          Math.round(milestone * 1.5 * cat.xpMultiplier)
        )
      );
    }
  }

  return items;
}

export interface HeatmapDay {
  dateKey: string; // YYYY-MM-DD
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  sessionIds: string[];
}

export interface ActivitySummary {
  days: HeatmapDay[];
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  todayReps: number;
  weekReps: number;
  monthReps: number;
  yearReps: number;
}

export function toLocalDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildContributionCalendar(
  sessions: ReadonlyArray<WorkoutSessionDTO>,
  categoryFilter: PushUpCategorySlug | "all" = "all",
  totalDays = 364,
  nowDate = new Date()
): ActivitySummary {
  const countByDate = new Map<string, number>();
  const sessionsByDate = new Map<string, string[]>();

  for (const s of sessions) {
    const key = toLocalDateKey(s.startedAt);
    const repsForDay =
      categoryFilter === "all"
        ? s.verifiedReps
        : s.categoryBreakdown[categoryFilter] ?? 0;
    if (repsForDay <= 0) continue;
    countByDate.set(key, (countByDate.get(key) ?? 0) + repsForDay);
    const existing = sessionsByDate.get(key) ?? [];
    existing.push(s.id);
    sessionsByDate.set(key, existing);
  }

  const end = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const days: HeatmapDay[] = [];

  for (let offset = totalDays - 1; offset >= 0; offset--) {
    const d = new Date(end);
    d.setDate(end.getDate() - offset);
    const key = toLocalDateKey(d);
    const count = countByDate.get(key) ?? 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      count === 0
        ? 0
        : count < 15
        ? 1
        : count < 35
        ? 2
        : count < 65
        ? 3
        : 4;
    days.push({
      dateKey: key,
      count,
      level,
      sessionIds: sessionsByDate.get(key) ?? [],
    });
  }

  // Compute streaks across the trailing timeline
  let longestStreak = 0;
  let running = 0;
  let totalActiveDays = 0;
  for (const day of days) {
    if (day.count > 0) {
      totalActiveDays += 1;
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
  }

  // Current streak allows today to still be in progress if yesterday was active
  let currentStreak = 0;
  const todayIdx = days.length - 1;
  let cursor = days[todayIdx]?.count > 0 ? todayIdx : todayIdx - 1;
  while (cursor >= 0 && days[cursor].count > 0) {
    currentStreak += 1;
    cursor -= 1;
  }

  const todayReps = days[todayIdx]?.count ?? 0;
  const weekReps = days.slice(-7).reduce((sum, d) => sum + d.count, 0);
  const monthReps = days.slice(-30).reduce((sum, d) => sum + d.count, 0);
  const yearReps = days.reduce((sum, d) => sum + d.count, 0);

  return {
    days,
    currentStreak,
    longestStreak,
    totalActiveDays,
    todayReps,
    weekReps,
    monthReps,
    yearReps,
  };
}
