"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Camera,
  CheckCircle2,
  XCircle,
  Zap,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { CATEGORY_BY_SLUG, PushUpCategorySlug } from "@/lib/pushup/categories";

export function SessionSummaryView() {
  const params = useParams<{ sessionId: string }>();
  const { sessions, tierProgress, achievements } = useApp();
  const session = sessions.find((s) => s.id === params.sessionId);

  if (!session) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-[#0D1219] p-8 text-center">
        <h1 className="text-xl font-bold text-white">Session not found</h1>
        <p className="mt-2 text-sm text-slate-400">
          This workout summary may have been cleared from local IndexedDB storage.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link
            href="/"
            className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-white"
          >
            Back to Dashboard
          </Link>
          <Link
            href="/track"
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
          >
            Start New Session
          </Link>
        </div>
      </div>
    );
  }

  const primarySpec =
    CATEGORY_BY_SLUG[session.primaryCategory as PushUpCategorySlug] ??
    CATEGORY_BY_SLUG.standard;
  const durationSec = Math.max(
    1,
    Math.round(
      (new Date(session.endedAt).getTime() -
        new Date(session.startedAt).getTime()) /
        1000
    )
  );
  const unlockedList = achievements
    .filter((a) => a.status === "completed")
    .slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/history"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Workout History
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-white">
            Workout Summary · {primarySpec.name}
          </h1>
          <p className="text-xs text-slate-400">
            {new Date(session.startedAt).toLocaleString()} · {durationSec}s ·{" "}
            {session.source === "simulator" ? "AI Simulator" : "Live Camera"}
          </p>
        </div>

        <Link
          href="/track"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
        >
          <Camera className="h-4 w-4" /> Train Again
        </Link>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-500/30 bg-[#0D1219] p-5">
          <p className="text-xs text-slate-400">Verified Reps</p>
          <p className="mt-1 text-3xl font-black text-emerald-400 tabular-nums">
            {session.verifiedReps}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <p className="text-xs text-slate-400">Rejected Reps</p>
          <p className="mt-1 text-3xl font-black text-rose-400 tabular-nums">
            {session.rejectedReps}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <p className="text-xs text-slate-400">Avg Form Quality</p>
          <p className="mt-1 text-3xl font-black text-white tabular-nums">
            {session.avgFormQuality}%
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <p className="text-xs text-slate-400">XP Earned</p>
          <p className="mt-1 inline-flex items-center gap-1.5 text-3xl font-black text-cyan-400 tabular-nums">
            <Zap className="h-6 w-6" />+{session.xpEarned}
          </p>
        </div>
      </div>

      {/* Breakdown & Tier Progress */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
          <h2 className="text-base font-bold text-white">
            Auto-Detected Category Breakdown
          </h2>
          <div className="mt-3 space-y-2.5">
            {Object.entries(session.categoryBreakdown).length === 0 ? (
              <p className="text-xs text-slate-400">
                No verified repetitions recorded in this session.
              </p>
            ) : (
              Object.entries(session.categoryBreakdown).map(([slug, count]) => {
                const spec = CATEGORY_BY_SLUG[slug as PushUpCategorySlug];
                return (
                  <div
                    key={slug}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#080B11] px-4 py-3 text-xs"
                  >
                    <span className="font-semibold text-white">
                      {spec?.name ?? slug}
                    </span>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {count} verified
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-3">
          <h2 className="text-base font-bold text-white">
            Tier & Milestone Progress
          </h2>
          <div className="rounded-xl border border-slate-800 bg-[#080B11] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">
                {tierProgress.currentTier.name} Tier
              </span>
              <span className="font-mono text-cyan-400 tabular-nums">
                {tierProgress.powerScore.toLocaleString()} Power Score
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400"
                style={{ width: `${tierProgress.progressPercent}%` }}
              />
            </div>
          </div>
          {unlockedList.map((ach) => (
            <div
              key={ach.id}
              className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              <Award className="h-4 w-4 text-emerald-400" />
              <span>
                Unlocked: <strong>{ach.title}</strong>
              </span>
            </div>
          ))}
        </section>
      </div>

      {/* Rep-by-Rep Table */}
      <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5">
        <h2 className="text-base font-bold text-white">
          Rep-by-Rep Biomechanical Breakdown
        </h2>
        {session.reps.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">
            No completed or attempted repetitions captured.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Rep</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Min Elbow</th>
                  <th className="py-2 pr-4">Avg Plank</th>
                  <th className="py-2 pr-4">Quality</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {session.reps.map((rep) => (
                  <tr key={rep.id}>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-white">
                      #{rep.repNumber}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-200">
                      {CATEGORY_BY_SLUG[rep.category]?.shortName ?? rep.category}
                    </td>
                    <td className="py-2.5 pr-4">
                      {rep.isValid ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Valid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-400">
                          <XCircle className="h-3.5 w-3.5" /> Rejected
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-300 tabular-nums">
                      {rep.minElbowAngleDeg}°
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-300 tabular-nums">
                      {rep.avgPlankAngleDeg ? `${rep.avgPlankAngleDeg}°` : "--"}
                    </td>
                    <td className="py-2.5 pr-4 font-mono font-bold text-white tabular-nums">
                      {rep.formQualityScore}%
                    </td>
                    <td className="py-2.5 text-slate-400">
                      {rep.isValid
                        ? `${rep.durationMs} ms clean cycle`
                        : rep.correctiveTip ?? rep.rejectionReason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
