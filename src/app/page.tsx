"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CalendarRange,
  Camera,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ContributionHeatmap } from "@/components/ContributionHeatmap";
import { PUSHUP_CATEGORIES } from "@/lib/pushup/categories";
import { makeDayCompletionKey, toPlanDateKey } from "@/lib/training/plans";

export default function DashboardPage() {
  const {
    isHydrated,
    profile,
    sessions,
    activity,
    achievements,
    tierProgress,
    totalVerifiedReps,
    avgFormQuality,
    categoryStats,
    activePlan,
    todayPlanDay,
    activeWeekStatus,
    trainingState,
    clientNow,
    loadSampleHistory,
  } = useApp();

  const todayCompletionKey =
    clientNow && activePlan && todayPlanDay
      ? makeDayCompletionKey(
          toPlanDateKey(clientNow),
          activePlan.id,
          todayPlanDay.id
        )
      : null;
  const completedPlanToday = Boolean(
    todayCompletionKey && trainingState.completedDayKeys[todayCompletionKey]
  );

  const dailyGoalPct = Math.min(
    100,
    Math.round((activity.todayReps / Math.max(1, profile.dailyGoalReps)) * 100)
  );

  const recentUnlocked = achievements
    .filter((a) => a.status === "completed")
    .slice(0, 4);

  const topCategories = [...PUSHUP_CATEGORIES]
    .sort(
      (a, b) =>
        categoryStats[b.slug].verifiedReps - categoryStats[a.slug].verifiedReps
    )
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Hero Action Header */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-[#0E1623] via-[#0B1018] to-[#070A0F] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              On-Device MediaPipe + OpenCV Vision Coach
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Welcome back, {profile.displayName}
            </h1>
            <p className="text-sm text-slate-300">
              Step in front of your camera to start hands-free tracking. ApexForm AI automatically detects your stance, classifies all 10 push-up variations, and counts only form-verified reps.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/track"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
              >
                <Camera className="h-4 w-4" />
                Start AI Camera Tracking
              </Link>
              <Link
                href="/calibration"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                Camera Calibration
              </Link>
              {!profile.onboardingCompleted ? (
                <Link
                  href="/onboarding"
                  className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/20"
                >
                  Guided Setup
                </Link>
              ) : null}
            </div>
          </div>

          {/* Power Tier Card */}
          <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-[#080C12]/90 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Overall Power Tier
              </span>
              <span
                className="rounded-lg px-2.5 py-0.5 text-xs font-bold uppercase"
                style={{
                  backgroundColor: `${tierProgress.currentTier.colorHex}20`,
                  color: tierProgress.currentTier.colorHex,
                }}
              >
                {tierProgress.currentTier.badgeText}
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <p
                className="text-2xl font-black"
                style={{ color: tierProgress.currentTier.colorHex }}
              >
                {tierProgress.currentTier.name}
              </p>
              <p className="font-mono text-sm font-bold text-slate-200 tabular-nums">
                {tierProgress.powerScore.toLocaleString()} pts
              </p>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all"
                style={{ width: `${tierProgress.progressPercent}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-400">
              {tierProgress.nextTier
                ? `${tierProgress.pointsToNext.toLocaleString()} pts to ${tierProgress.nextTier.name}`
                : "Maximum Legend Tier achieved!"}
            </p>
          </div>
        </div>
      </section>

      {/* Empty State Helper Banner when user has 0 sessions */}
      {isHydrated && sessions.length === 0 ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed border-cyan-500/40 bg-cyan-950/15 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-bold text-white">
              No verified workouts recorded yet
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Start a live camera or AI simulator workout right now, or load 21 days of sample biomechanical history to preview analytics, streaks, heatmaps, and tiers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSampleHistory()}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Load Sample History
          </button>
        </div>
      ) : null}

      {/* Top KPI Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Verified Push-Ups</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-3xl font-black text-white tabular-nums">
            {totalVerifiedReps.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {sessions.length} verified sessions logged
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Today&apos;s Repetitions</span>
            <Target className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2 text-3xl font-black text-white tabular-nums">
            {activity.todayReps}{" "}
            <span className="text-sm font-medium text-slate-400">
              / {profile.dailyGoalReps}
            </span>
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-cyan-400"
              style={{ width: `${dailyGoalPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Current Consistency Streak</span>
            <Flame className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-3xl font-black text-white tabular-nums">
            {activity.currentStreak}{" "}
            <span className="text-sm font-medium text-slate-400">days</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Weekly volume: {activity.weekReps} reps
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Average Form Quality</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-3xl font-black text-white tabular-nums">
            {avgFormQuality}%
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Posture & full-ROM fidelity
          </p>
        </div>
      </section>

      {/* Active Training Plan / Today's Scheduled Chest Session */}
      {activePlan && todayPlanDay && activeWeekStatus ? (
        <section className="rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-[#0C1521] via-[#0D1219] to-[#0A1018] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300">
                  <CalendarRange className="h-3.5 w-3.5" />
                  {activePlan.name} · Week {activeWeekStatus.weekNumber}/{activeWeekStatus.totalWeeks}
                </span>
                {activeWeekStatus.isDeload ? (
                  <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-300">
                    Deload Week
                  </span>
                ) : null}
                {completedPlanToday ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/20 px-2 py-0.5 font-semibold text-cyan-300">
                    <CheckCircle2 className="h-3 w-3" /> Completed Today
                  </span>
                ) : null}
              </div>
              <h2 className="text-base font-bold text-white">
                {todayPlanDay.weekdayLabel}: {todayPlanDay.title}
              </h2>
              <p className="text-xs text-slate-400">
                {todayPlanDay.isRestDay
                  ? todayPlanDay.notes
                  : `${todayPlanDay.exercises.length} structured exercises · ~${todayPlanDay.estimatedMinutes} min · ${todayPlanDay.focusArea}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/plans"
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                Weekly Schedule
              </Link>
              {!todayPlanDay.isRestDay ? (
                <Link
                  href={`/track?planId=${activePlan.id}&dayId=${todayPlanDay.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Camera className="h-3.5 w-3.5" /> Start Guided Session
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* Activity Heatmap + Category Mastery */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">
                Activity Contribution Graph
              </h2>
              <p className="text-xs text-slate-400">
                Select any day to inspect verified session breakdown
              </p>
            </div>
            <Link
              href="/activity"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
            >
              Full Calendar <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <ContributionHeatmap activity={activity} sessions={sessions} compact />
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              Category Progress
            </h2>
            <Link
              href="/categories"
              className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
            >
              All 10 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {topCategories.map((cat) => {
              const stat = categoryStats[cat.slug];
              const pct = Math.min(100, Math.round((stat.verifiedReps / 100) * 100));
              return (
                <Link
                  key={cat.slug}
                  href={`/categories/${cat.slug}`}
                  className="block rounded-xl border border-slate-800/80 bg-[#080B11] p-3 transition hover:border-slate-700"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-100">
                      {cat.shortName}
                    </span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {stat.verifiedReps} reps · {cat.xpMultiplier}x XP
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(stat.verifiedReps > 0 ? 6 : 0, pct)}%`,
                        backgroundColor: cat.accentHex,
                      }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recent Achievements & Quick Actions */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              Recent Achievements
            </h2>
            <Link
              href="/achievements"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
            >
              Achievement Center <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentUnlocked.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
              Complete your first verified push-up set to unlock{" "}
              <strong className="text-slate-200">First Successful Session</strong> and category milestones!
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {recentUnlocked.map((ach) => (
                <div
                  key={ach.id}
                  className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5"
                >
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-emerald-400" />
                    <span className="text-xs font-bold text-white">
                      {ach.title}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300">
                    {ach.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <h2 className="text-base font-bold text-white">Quick Workflows</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Link
              href="/reminders"
              className="rounded-xl border border-slate-800 bg-[#080B11] p-4 transition hover:border-emerald-500/40"
            >
              <Zap className="h-5 w-5 text-amber-400" />
              <p className="mt-2 text-sm font-bold text-white">Smart Alarms</p>
              <p className="mt-0.5 text-xs text-slate-400">
                Schedule hourly micro-sets with quiet hours & rest cooldowns.
              </p>
            </Link>
            <Link
              href="/leaderboards"
              className="rounded-xl border border-slate-800 bg-[#080B11] p-4 transition hover:border-cyan-500/40"
            >
              <TrendingUp className="h-5 w-5 text-cyan-400" />
              <p className="mt-2 text-sm font-bold text-white">Leaderboards</p>
              <p className="mt-0.5 text-xs text-slate-400">
                Compete fairly in global, friends, and category rankings.
              </p>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
