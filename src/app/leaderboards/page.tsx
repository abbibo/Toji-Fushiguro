"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ShieldCheck, Trophy } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { PUSHUP_CATEGORIES, PushUpCategorySlug } from "@/lib/pushup/categories";
import {
  buildLeaderboard,
  LeaderboardPeriod,
  LeaderboardScope,
} from "@/lib/storage/leaderboardData";

function LeaderboardsContent() {
  const searchParams = useSearchParams();
  const initialCategory = (searchParams.get("category") ?? "all") as
    | PushUpCategorySlug
    | "all";

  const { profile, sessions, powerScore, avgFormQuality, clientNow } = useApp();
  const [category, setCategory] = useState<PushUpCategorySlug | "all">(
    initialCategory
  );
  const [scope, setScope] = useState<LeaderboardScope>("global");
  const [period, setPeriod] = useState<LeaderboardPeriod>("weekly");

  const entries = useMemo(
    () =>
      buildLeaderboard({
        category,
        scope,
        period,
        profile,
        sessions,
        userPowerScore: powerScore,
        userAvgQuality: avgFormQuality,
        nowMs: clientNow?.getTime() ?? 0,
      }),
    [avgFormQuality, category, clientNow, period, powerScore, profile, scope, sessions]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Leaderboards</h1>
          <p className="mt-1 text-sm text-slate-400">
            Fair competition weighted by verified reps, difficulty multipliers, and biomechanical form quality.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
          <ShieldCheck className="h-4 w-4" />
          Anti-Farming Verified Scoring
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800 bg-[#0D1219] p-4">
        <select
          aria-label="Leaderboard category"
          value={category}
          onChange={(e) =>
            setCategory(e.target.value as PushUpCategorySlug | "all")
          }
          className="rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-xs text-white"
        >
          <option value="all">Overall Power Ranking</option>
          {PUSHUP_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name} ({c.xpMultiplier}x XP)
            </option>
          ))}
        </select>

        <div className="inline-flex rounded-xl border border-slate-800 bg-[#080B11] p-1 text-xs">
          {(["global", "friends"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={`rounded-lg px-3 py-1.5 font-semibold capitalize ${
                scope === s
                  ? "bg-cyan-400 text-slate-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-[#080B11] p-1 text-xs">
          {(
            [
              { id: "weekly", label: "Weekly" },
              { id: "monthly", label: "Monthly" },
              { id: "all_time", label: "All-Time" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`rounded-lg px-3 py-1.5 font-semibold ${
                period === p.id
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0D1219]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 bg-[#080B11] text-slate-400">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Athlete</th>
              <th className="px-4 py-3">Tier</th>
              <th className="px-4 py-3">Verified Reps</th>
              <th className="px-4 py-3">Avg Quality</th>
              <th className="px-4 py-3 text-right">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {entries.map((entry) => (
              <tr
                key={entry.userId}
                className={
                  entry.isCurrentUser ? "bg-emerald-950/25" : "hover:bg-slate-900/40"
                }
              >
                <td className="px-4 py-3 font-mono font-bold text-white">
                  {entry.rank <= 3 ? (
                    <span className="inline-flex items-center gap-1 text-amber-400">
                      <Trophy className="h-3.5 w-3.5" /> #{entry.rank}
                    </span>
                  ) : (
                    `#${entry.rank}`
                  )}
                </td>
                <td className="px-4 py-3">
                  <p className="font-bold text-white">{entry.displayName}</p>
                  <p className="text-[11px] text-slate-400">@{entry.handle}</p>
                </td>
                <td className="px-4 py-3 text-slate-200">{entry.tierName}</td>
                <td className="px-4 py-3 font-mono text-slate-200 tabular-nums">
                  {entry.verifiedReps.toLocaleString()}
                </td>
                <td className="px-4 py-3 font-mono text-emerald-400 tabular-nums">
                  {entry.avgFormQuality}%
                </td>
                <td className="px-4 py-3 text-right font-mono font-bold text-white tabular-nums">
                  {entry.score.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function LeaderboardsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-8 text-center text-sm text-slate-400">
          Loading leaderboards...
        </div>
      }
    >
      <LeaderboardsContent />
    </Suspense>
  );
}
