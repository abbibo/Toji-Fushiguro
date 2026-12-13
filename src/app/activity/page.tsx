"use client";

import React, { useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { ContributionHeatmap } from "@/components/ContributionHeatmap";
import { PUSHUP_CATEGORIES, PushUpCategorySlug } from "@/lib/pushup/categories";
import { buildContributionCalendar } from "@/lib/pushup/gamification";

export default function ActivityCalendarPage() {
  const { sessions, clientNow, activity } = useApp();
  const [categoryFilter, setCategoryFilter] = useState<
    PushUpCategorySlug | "all"
  >("all");

  const filteredActivity = useMemo(
    () =>
      clientNow
        ? buildContributionCalendar(sessions, categoryFilter, 364, clientNow)
        : activity,
    [activity, categoryFilter, clientNow, sessions]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            Activity Contribution Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            52-week verified repetition heatmap inspired by GitHub contribution graphs. Click any cell to inspect sessions logged that day.
          </p>
        </div>

        <select
          aria-label="Filter heatmap by push-up category"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as PushUpCategorySlug | "all")
          }
          className="rounded-xl border border-slate-700 bg-[#0D1219] px-3 py-2 text-xs text-white"
        >
          <option value="all">All Categories Combined</option>
          {PUSHUP_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Period Summaries */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Today", value: filteredActivity.todayReps },
          { label: "Last 7 Days", value: filteredActivity.weekReps },
          { label: "Last 30 Days", value: filteredActivity.monthReps },
          { label: "365-Day Total", value: filteredActivity.yearReps },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-800 bg-[#0D1219] p-4"
          >
            <p className="text-xs text-slate-400">{card.label}</p>
            <p className="mt-1 text-3xl font-black text-white tabular-nums">
              {card.value.toLocaleString()}{" "}
              <span className="text-xs font-normal text-slate-400">reps</span>
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-6">
        <ContributionHeatmap activity={filteredActivity} sessions={sessions} />
      </div>
    </div>
  );
}
