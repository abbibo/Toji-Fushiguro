import { NextRequest, NextResponse } from "next/server";
import { PushUpCategorySlug } from "@/lib/pushup/categories";
import {
  buildLeaderboard,
  LeaderboardPeriod,
  LeaderboardScope,
} from "@/lib/storage/leaderboardData";
import { DEFAULT_PROFILE } from "@/lib/storage/indexedDbStore";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const category = (searchParams.get("category") ?? "all") as
    | PushUpCategorySlug
    | "all";
  const scope = (searchParams.get("scope") ?? "global") as LeaderboardScope;
  const period = (searchParams.get("period") ?? "weekly") as LeaderboardPeriod;

  const entries = buildLeaderboard({
    category,
    scope,
    period,
    profile: DEFAULT_PROFILE,
    sessions: [],
    userPowerScore: 0,
    userAvgQuality: 0,
  });

  return NextResponse.json({
    category,
    scope,
    period,
    antiFarmingPolicy: {
      minRepDurationMs: 360,
      confidenceThreshold: 0.45,
      dailyDiminishingThreshold: 250,
    },
    entries,
  });
}
