"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
  TrendingUp,
  Wind,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { ExerciseDemoPlayer } from "./ExerciseDemoPlayer";
import { MuscleFocusDiagram } from "./MuscleFocusDiagram";
import { getCategorySpec, PushUpCategorySlug } from "@/lib/pushup/categories";
import { buildLeaderboard } from "@/lib/storage/leaderboardData";

export function CategoryDetailView({ slug }: { slug: PushUpCategorySlug }) {
  const {
    profile,
    sessions,
    categoryStats,
    achievements,
    powerScore,
    avgFormQuality,
    clientNow,
  } = useApp();

  const spec = getCategorySpec(slug);
  const stat = categoryStats[slug];
  const catAchievements = achievements.filter((a) => a.scope === slug);
  const topLeaderboard = buildLeaderboard({
    category: slug,
    scope: "global",
    period: "all_time",
    profile,
    sessions,
    userPowerScore: powerScore,
    userAvgQuality: avgFormQuality,
    nowMs: clientNow?.getTime() ?? 0,
  }).slice(0, 5);

  const recentSessions = sessions
    .filter((s) => (s.categoryBreakdown[slug] ?? 0) > 0)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/categories"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Push-Up Library
          </Link>
          <div className="flex items-center gap-3">
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: spec.accentHex }}
            />
            <h1 className="text-2xl font-extrabold text-white">{spec.name}</h1>
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-400">
              {spec.xpMultiplier}x XP
            </span>
          </div>
          <p className="text-sm text-slate-300">{spec.description}</p>
        </div>

        <Link
          href="/track"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
        >
          <Camera className="h-4 w-4" /> Train {spec.shortName}
        </Link>
      </div>

      {/* Category KPIs */}
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: "Verified Reps", value: stat.verifiedReps.toLocaleString() },
          { label: "Category XP", value: stat.xpEarned.toLocaleString() },
          { label: "Best Session", value: `${stat.bestSession} reps` },
          { label: "Avg Form Quality", value: `${stat.avgQuality}%` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-800 bg-[#0D1219] p-4"
          >
            <p className="text-xs text-slate-400">{kpi.label}</p>
            <p className="mt-1 text-2xl font-black text-white tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Live Biomechanical Demonstration & Step-by-Step Instructions */}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">
                Interactive Form Demonstration & Tempo Pacer
              </h2>
              <p className="text-xs text-slate-400">
                {spec.equipmentRequired} · Target Tempo {spec.recommendedTempo} · Rest {spec.recommendedRestSec}s
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#080B11] px-2.5 py-1 text-xs text-slate-300">
              <Clock className="h-3.5 w-3.5 text-cyan-400" />
              {spec.recommendedRestSec}s rest
            </span>
          </div>
          <ExerciseDemoPlayer
            slug={slug}
            tempo={spec.recommendedTempo}
            targetReps={10}
          />
        </section>

        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
          <h2 className="text-base font-bold text-white">
            Step-by-Step Form Instructions
          </h2>
          <ol className="space-y-2 text-xs text-slate-200">
            {spec.steps.map((step, idx) => (
              <li
                key={step}
                className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-[#080B11] p-3"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-mono text-[11px] font-bold text-emerald-400">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>

          <div className="flex items-start gap-2 rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-3 text-xs text-cyan-200">
            <Wind className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
            <div>
              <strong className="text-white">Breathing Cue:</strong>{" "}
              {spec.breathingCue}
            </div>
          </div>
        </section>
      </div>

      {/* Muscle Activation Diagram & Skill Ladder Progression */}
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
          <h2 className="text-base font-bold text-white">
            Target Muscle Activation Profile
          </h2>
          <MuscleFocusDiagram weights={spec.muscleWeights} />
        </section>

        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              Push-Up Skill Ladder
            </h2>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-xs text-slate-400">
            Master full-depth reps at ≥ 75% form quality before advancing to the next variation lever.
          </p>
          <div className="space-y-2.5">
            {spec.easierVariationSlug ? (
              <Link
                href={`/categories/${spec.easierVariationSlug}`}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#080B11] p-3.5 text-xs transition hover:border-slate-600"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Easier Regression
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-white">
                    {getCategorySpec(spec.easierVariationSlug).name}
                  </p>
                </div>
                <ArrowLeft className="h-4 w-4 text-cyan-400" />
              </Link>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-800 p-3 text-xs text-slate-500">
                Foundational entry point — no easier regression needed.
              </div>
            )}

            {spec.harderVariationSlug ? (
              <Link
                href={`/categories/${spec.harderVariationSlug}`}
                className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3.5 text-xs transition hover:border-emerald-400"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Next Harder Progression
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-white">
                    {getCategorySpec(spec.harderVariationSlug).name}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-emerald-400" />
              </Link>
            ) : (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3 text-xs text-emerald-300">
                Top-tier movement on this skill branch!
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Biomechanical Rules */}
        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              AI Detection & Form Validation Rules
            </h2>
            <Info className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3.5 text-xs text-slate-300">
            <strong className="text-cyan-300">Recommended Camera Angle:</strong>{" "}
            {spec.optimalCameraAngle}
          </div>

          <dl className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
              <dt className="text-slate-400">Required Bottom Depth</dt>
              <dd className="mt-0.5 font-mono font-bold text-white">
                ≤ {spec.rules.bottomMaxElbowAngleDeg}° elbow
              </dd>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
              <dt className="text-slate-400">Required Top Lockout</dt>
              <dd className="mt-0.5 font-mono font-bold text-white">
                ≥ {spec.rules.lockoutMinElbowAngleDeg}° elbow
              </dd>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
              <dt className="text-slate-400">Min Plank Alignment</dt>
              <dd className="mt-0.5 font-mono font-bold text-white">
                ≥ {spec.rules.minPlankAlignmentDeg}°
              </dd>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
              <dt className="text-slate-400">Max Shoulder Flare</dt>
              <dd className="mt-0.5 font-mono font-bold text-white">
                ≤ {spec.rules.maxShoulderFlareDeg}°
              </dd>
            </div>
          </dl>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Auto-Classification Signals
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
              {spec.keyDetectionSignals.map((sig) => (
                <li key={sig} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>{sig}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Coaching & Common Faults */}
        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
          <h2 className="text-base font-bold text-white">
            Coaching Cues & Muscle Focus
          </h2>
          <div className="flex flex-wrap gap-2">
            {spec.targetMuscles.map((m) => (
              <span
                key={m}
                className="rounded-lg border border-slate-700 bg-[#080B11] px-2.5 py-1 text-xs font-medium text-slate-200"
              >
                {m}
              </span>
            ))}
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Coaching Tips
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
              {spec.coachingTips.map((tip) => (
                <li key={tip}>• {tip}</li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-400">
              Common Rejection Causes
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
              {spec.commonMistakes.map((err) => (
                <li key={err} className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <span>{err}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Category Milestones & Leaderboard Preview */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <h2 className="text-base font-bold text-white">
            {spec.shortName} Milestones
          </h2>
          <div className="mt-3 space-y-2.5">
            {catAchievements.map((ach) => (
              <div
                key={ach.id}
                className="rounded-xl border border-slate-800 bg-[#080B11] p-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                    <Award
                      className={`h-3.5 w-3.5 ${
                        ach.status === "completed"
                          ? "text-emerald-400"
                          : "text-slate-500"
                      }`}
                    />
                    {ach.title}
                  </span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    {ach.current} / {ach.target}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-500"
                    style={{ width: `${ach.progressPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              {spec.shortName} Global Top 5
            </h2>
            <Link
              href={`/leaderboards?category=${slug}`}
              className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
            >
              View Full Leaderboard
            </Link>
          </div>
          <div className="space-y-2">
            {topLeaderboard.map((row) => (
              <div
                key={row.userId}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                  row.isCurrentUser
                    ? "border-emerald-500/40 bg-emerald-950/20"
                    : "border-slate-800 bg-[#080B11]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-slate-400">
                    #{row.rank}
                  </span>
                  <span className="font-semibold text-white">
                    {row.displayName}
                  </span>
                </div>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {row.score.toLocaleString()} pts
                </span>
              </div>
            ))}
          </div>

          {recentSessions.length > 0 ? (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recent {spec.shortName} Sessions
              </h3>
              <div className="mt-2 space-y-1.5">
                {recentSessions.map((s) => (
                  <Link
                    key={s.id}
                    href={`/summary/${s.id}`}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#080B11] px-3 py-2 text-xs hover:border-slate-700"
                  >
                    <span className="text-slate-300">
                      {new Date(s.startedAt).toLocaleDateString()}
                    </span>
                    <span className="font-mono text-white tabular-nums">
                      {s.categoryBreakdown[slug]} reps · {s.avgFormQuality}%
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
