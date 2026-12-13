import { getCategorySpec, PushUpCategorySlug } from "../pushup/categories";
import { resolvePowerTier, WorkoutSessionDTO } from "../pushup/gamification";
import { LeaderboardEntry, UserProfile } from "./types";

export type LeaderboardScope = "global" | "friends";
export type LeaderboardPeriod = "weekly" | "monthly" | "all_time";

interface CohortSeed {
  userId: string;
  displayName: string;
  handle: string;
  isFriend: boolean;
  baseVerified: number;
  avgQuality: number;
  specialty: PushUpCategorySlug;
}

const COHORT_SEEDS: CohortSeed[] = [
  { userId: "ath-1", displayName: "Sora Takahashi", handle: "sora_calisthenics", isFriend: true, baseVerified: 1420, avgQuality: 94, specialty: "diamond" },
  { userId: "ath-2", displayName: "Elena Vance", handle: "elena_v", isFriend: true, baseVerified: 1180, avgQuality: 92, specialty: "archer" },
  { userId: "ath-3", displayName: "Marcus Cole", handle: "mcole_fit", isFriend: false, baseVerified: 1640, avgQuality: 89, specialty: "standard" },
  { userId: "ath-4", displayName: "Priya Nair", handle: "priya_moves", isFriend: true, baseVerified: 860, avgQuality: 95, specialty: "pike" },
  { userId: "ath-5", displayName: "Devon Brooks", handle: "dbrooks_plyo", isFriend: false, baseVerified: 1290, avgQuality: 91, specialty: "explosive" },
  { userId: "ath-6", displayName: "Lukas Meyer", handle: "lukas_iron", isFriend: false, baseVerified: 740, avgQuality: 88, specialty: "wide" },
  { userId: "ath-7", displayName: "Hana Kim", handle: "hana_k", isFriend: true, baseVerified: 520, avgQuality: 93, specialty: "narrow" },
  { userId: "ath-8", displayName: "Mateo Silva", handle: "mateo_bar", isFriend: false, baseVerified: 990, avgQuality: 90, specialty: "decline" },
  { userId: "ath-9", displayName: "Noah Reed", handle: "noah_foundation", isFriend: false, baseVerified: 340, avgQuality: 87, specialty: "knee" },
  { userId: "ath-10", displayName: "Aria Chen", handle: "aria_tempo", isFriend: true, baseVerified: 610, avgQuality: 91, specialty: "incline" },
];

export function buildLeaderboard(params: {
  category: PushUpCategorySlug | "all";
  scope: LeaderboardScope;
  period: LeaderboardPeriod;
  profile: UserProfile;
  sessions: ReadonlyArray<WorkoutSessionDTO>;
  userPowerScore: number;
  userAvgQuality: number;
  nowMs?: number;
}): LeaderboardEntry[] {
  const {
    category,
    scope,
    period,
    profile,
    sessions,
    userPowerScore,
    userAvgQuality,
    nowMs = 0,
  } = params;

  const periodFactor = period === "weekly" ? 0.14 : period === "monthly" ? 0.42 : 1.0;
  const cutoffMs =
    nowMs <= 0
      ? 0
      : period === "weekly"
      ? nowMs - 7 * 86400000
      : period === "monthly"
      ? nowMs - 30 * 86400000
      : 0;

  const filteredSessions = sessions.filter(
    (s) => new Date(s.startedAt).getTime() >= cutoffMs
  );

  let userVerified = 0;
  let userCategoryXp = 0;

  for (const s of filteredSessions) {
    if (category === "all") {
      userVerified += s.verifiedReps;
      userCategoryXp += s.xpEarned;
    } else {
      const catReps = s.categoryBreakdown[category] ?? 0;
      userVerified += catReps;
      const mult = getCategorySpec(category).xpMultiplier;
      userCategoryXp += Math.round(catReps * 10 * mult * (0.65 + 0.55 * (s.avgFormQuality / 100)));
    }
  }

  const userScore =
    category === "all" && period === "all_time" ? userPowerScore : userCategoryXp;

  const entries: Omit<LeaderboardEntry, "rank">[] = COHORT_SEEDS.filter((c) =>
    scope === "friends" ? c.isFriend : true
  ).map((seed) => {
    const catShare =
      category === "all" ? 1.0 : seed.specialty === category ? 0.36 : 0.11;
    const verifiedReps = Math.max(
      4,
      Math.round(seed.baseVerified * periodFactor * catShare)
    );
    const mult = category === "all" ? 1.18 : getCategorySpec(category).xpMultiplier;
    const score = Math.round(
      verifiedReps * 10 * mult * (0.65 + 0.55 * (seed.avgQuality / 100)) * (category === "all" && period === "all_time" ? 1.35 : 1)
    );
    const tier = resolvePowerTier(score * (category === "all" ? 1 : 3)).currentTier.name;
    return {
      userId: seed.userId,
      displayName: seed.displayName,
      handle: seed.handle,
      isCurrentUser: false,
      isFriend: seed.isFriend,
      verifiedReps,
      avgFormQuality: seed.avgQuality,
      score,
      tierName: tier,
      verificationConfidenceAvg: 0.92,
    };
  });

  entries.push({
    userId: profile.id,
    displayName: `${profile.displayName} (You)`,
    handle: profile.handle,
    isCurrentUser: true,
    isFriend: true,
    verifiedReps: userVerified,
    avgFormQuality: userAvgQuality,
    score: userScore,
    tierName: resolvePowerTier(userPowerScore).currentTier.name,
    verificationConfidenceAvg: userVerified > 0 ? 0.91 : 0,
  });

  return entries
    .sort((a, b) => b.score - a.score || b.verifiedReps - a.verifiedReps)
    .map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }));
}
