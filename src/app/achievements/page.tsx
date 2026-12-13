"use client";

import React, { useMemo, useState } from "react";
import { Award, CheckCircle2, Lock, Sparkles } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { PUSHUP_CATEGORIES, PushUpCategorySlug } from "@/lib/pushup/categories";
import { AchievementStatus } from "@/lib/pushup/gamification";

export default function AchievementsPage() {
  const { achievements } = useApp();
  const [statusFilter, setStatusFilter] = useState<"all" | AchievementStatus>("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | "global" | PushUpCategorySlug>(
    "all"
  );

  const completedCount = achievements.filter((a) => a.status === "completed").length;
  const inProgressCount = achievements.filter((a) => a.status === "in_progress").length;

  const filtered = useMemo(() => {
    return achievements.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (scopeFilter !== "all" && item.scope !== scopeFilter) return false;
      return true;
    });
  }, [achievements, scopeFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            Achievement Center
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {completedCount} completed · {inProgressCount} in progress ·{" "}
            {achievements.length} total milestones across all 10 categories
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter by category"
            value={scopeFilter}
            onChange={(e) =>
              setScopeFilter(
                e.target.value as "all" | "global" | PushUpCategorySlug
              )
            }
            className="rounded-xl border border-slate-700 bg-[#0D1219] px-3 py-2 text-xs text-white"
          >
            <option value="all">All Scopes</option>
            <option value="global">Global Milestones</option>
            {PUSHUP_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-800 bg-[#0D1219] p-1 text-xs">
            {(["all", "completed", "in_progress", "locked"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1 font-medium capitalize transition ${
                  statusFilter === st
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((ach) => (
          <div
            key={ach.id}
            className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
              ach.status === "completed"
                ? "border-emerald-500/40 bg-emerald-950/15"
                : ach.status === "in_progress"
                ? "border-cyan-500/30 bg-[#0D1219]"
                : "border-slate-800/80 bg-[#080B11] opacity-80"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {ach.status === "completed" ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : ach.status === "in_progress" ? (
                    <Sparkles className="h-5 w-5 text-cyan-400" />
                  ) : (
                    <Lock className="h-5 w-5 text-slate-500" />
                  )}
                  <h2 className="text-sm font-bold text-white">{ach.title}</h2>
                </div>
                <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300">
                  +{ach.xpBonus} XP
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-400">{ach.description}</p>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
                <span className="capitalize">{ach.status.replace("_", " ")}</span>
                <span>
                  {ach.current.toLocaleString()} / {ach.target.toLocaleString()}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    ach.status === "completed"
                      ? "bg-emerald-400"
                      : "bg-cyan-400"
                  }`}
                  style={{ width: `${ach.progressPercent}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
          <Award className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-2">No achievements match the selected filters.</p>
        </div>
      ) : null}
    </div>
  );
}
