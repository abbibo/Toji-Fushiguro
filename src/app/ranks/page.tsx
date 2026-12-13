"use client";

import React from "react";
import Link from "next/link";
import { Crown, ShieldCheck, TrendingUp } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { PUSHUP_CATEGORIES } from "@/lib/pushup/categories";
import { POWER_TIERS } from "@/lib/pushup/gamification";

export default function RanksPage() {
  const {
    tierProgress,
    totalXp,
    activity,
    avgFormQuality,
    achievements,
    categoryStats,
  } = useApp();

  const completedAchievements = achievements.filter(
    (a) => a.status === "completed"
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white">
          Overall Ranking & Power Tiers
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Progress from Beginner to Legend using verified volume, variation difficulty multipliers, form quality, streak consistency, and achievements.
        </p>
      </div>

      {/* Hero Power Score */}
      <section className="rounded-3xl border border-slate-800 bg-gradient-to-br from-[#0E1623] to-[#080B11] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-700"
              style={{
                backgroundColor: `${tierProgress.currentTier.colorHex}20`,
                color: tierProgress.currentTier.colorHex,
              }}
            >
              <Crown className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                Current Rank · {tierProgress.currentTier.badgeText}
              </p>
              <h2
                className="text-3xl font-black"
                style={{ color: tierProgress.currentTier.colorHex }}
              >
                {tierProgress.currentTier.name}
              </h2>
            </div>
          </div>

          <div className="text-right">
            <p className="text-xs text-slate-400">Total Power Score</p>
            <p className="font-mono text-3xl font-black text-white tabular-nums">
              {tierProgress.powerScore.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400"
            style={{ width: `${tierProgress.progressPercent}%` }}
          />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
            <span className="text-slate-400">Base Difficulty XP</span>
            <p className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
              {totalXp.toLocaleString()} XP
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
            <span className="text-slate-400">Streak Multiplier</span>
            <p className="mt-0.5 font-mono text-base font-bold text-amber-400 tabular-nums">
              +{(Math.min(30, activity.currentStreak) * 1.5).toFixed(1)}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
            <span className="text-slate-400">Form Quality Factor</span>
            <p className="mt-0.5 font-mono text-base font-bold text-emerald-400 tabular-nums">
              {(0.85 + 0.25 * (avgFormQuality / 100)).toFixed(2)}x
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
            <span className="text-slate-400">Achievement Bonus</span>
            <p className="mt-0.5 font-mono text-base font-bold text-cyan-400 tabular-nums">
              +{(completedAchievements * 150).toLocaleString()} pts
            </p>
          </div>
        </div>
      </section>

      {/* 9-Tier Progression Ladder */}
      <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
        <h2 className="text-base font-bold text-white">
          9-Tier Competitive Ladder
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {POWER_TIERS.map((tier) => {
            const isCurrent = tier.name === tierProgress.currentTier.name;
            const unlocked = tierProgress.powerScore >= tier.minScore;
            return (
              <div
                key={tier.name}
                className={`rounded-xl border p-4 ${
                  isCurrent
                    ? "border-emerald-400 bg-emerald-950/20"
                    : unlocked
                    ? "border-slate-700 bg-[#080B11]"
                    : "border-slate-800/70 bg-[#080B11]/60 opacity-65"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-sm font-black"
                    style={{ color: tier.colorHex }}
                  >
                    {tier.name}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {tier.badgeText}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-300 tabular-nums">
                  {tier.minScore.toLocaleString()}
                  {tier.maxScore ? ` – ${tier.maxScore.toLocaleString()}` : "+"} pts
                </p>
                {isCurrent ? (
                  <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" /> Active Tier
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Individual Category Rankings */}
      <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">
            Category Mastery Rankings
          </h2>
          <TrendingUp className="h-4 w-4 text-cyan-400" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PUSHUP_CATEGORIES.map((cat) => {
            const stat = categoryStats[cat.slug];
            const catTier =
              stat.xpEarned >= 2500
                ? "Master"
                : stat.xpEarned >= 1000
                ? "Gold"
                : stat.xpEarned >= 350
                ? "Silver"
                : stat.xpEarned >= 100
                ? "Bronze"
                : "Unranked";
            return (
              <Link
                key={cat.slug}
                href={`/categories/${cat.slug}`}
                className="rounded-xl border border-slate-800 bg-[#080B11] p-3.5 transition hover:border-slate-600"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">
                    {cat.shortName}
                  </span>
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: cat.accentHex }}
                  />
                </div>
                <p className="mt-2 font-mono text-lg font-black text-emerald-400 tabular-nums">
                  {stat.xpEarned.toLocaleString()} XP
                </p>
                <p className="text-[11px] text-slate-400">
                  {catTier} · {stat.verifiedReps} verified
                </p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
