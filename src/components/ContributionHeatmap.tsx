"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, ChevronRight, Flame } from "lucide-react";
import { CATEGORY_BY_SLUG, PushUpCategorySlug } from "@/lib/pushup/categories";
import { ActivitySummary, HeatmapDay, WorkoutSessionDTO } from "@/lib/pushup/gamification";

interface ContributionHeatmapProps {
  activity: ActivitySummary;
  sessions: ReadonlyArray<WorkoutSessionDTO>;
  compact?: boolean;
}

const LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-slate-900 border-slate-800/80 hover:border-slate-600",
  1: "bg-emerald-950/90 border-emerald-800/60 hover:border-emerald-500",
  2: "bg-emerald-700/80 border-emerald-600/60 hover:border-emerald-400",
  3: "bg-emerald-500/90 border-emerald-400/70 hover:border-emerald-300",
  4: "bg-emerald-400 border-emerald-200 hover:border-white",
};

export function ContributionHeatmap({
  activity,
  sessions,
  compact = false,
}: ContributionHeatmapProps) {
  const [selectedDay, setSelectedDay] = useState<HeatmapDay | null>(() => {
    const active = [...activity.days].reverse().find((d) => d.count > 0);
    return active ?? activity.days[activity.days.length - 1] ?? null;
  });

  const displayDays = compact ? activity.days.slice(-112) : activity.days;

  // Group into 7-day columns (Sunday -> Saturday)
  const weeks = useMemo(() => {
    const cols: HeatmapDay[][] = [];
    for (let i = 0; i < displayDays.length; i += 7) {
      cols.push(displayDays.slice(i, i + 7));
    }
    return cols;
  }, [displayDays]);

  const selectedSessions = useMemo(() => {
    if (!selectedDay) return [];
    const ids = new Set(selectedDay.sessionIds);
    return sessions.filter((s) => ids.has(s.id));
  }, [selectedDay, sessions]);

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto pb-2">
        <div className="inline-flex gap-1.5" role="grid" aria-label="Push-up activity contribution graph">
          {weeks.map((week, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-1.5" role="row">
              {week.map((day) => {
                const isSelected = selectedDay?.dateKey === day.dateKey;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    title={`${day.dateKey}: ${day.count} verified reps`}
                    aria-label={`${day.dateKey}: ${day.count} verified reps`}
                    className={`h-3.5 w-3.5 rounded-[3px] border transition ${
                      LEVEL_CLASSES[day.level]
                    } ${isSelected ? "ring-2 ring-cyan-400 ring-offset-1 ring-offset-[#0D1219]" : ""}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            Streak: <strong className="tabular-nums text-white">{activity.currentStreak}d</strong>
          </span>
          <span>
            Best: <strong className="tabular-nums text-white">{activity.longestStreak}d</strong>
          </span>
          <span>
            Active days: <strong className="tabular-nums text-white">{activity.totalActiveDays}</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className={`inline-block h-3 w-3 rounded-[2px] border ${LEVEL_CLASSES[lvl]}`}
            />
          ))}
          <span>More</span>
        </div>
      </div>

      {selectedDay ? (
        <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Calendar className="h-3.5 w-3.5 text-cyan-400" />
              <span>{selectedDay.dateKey}</span>
            </div>
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-400 tabular-nums">
              {selectedDay.count} verified reps
            </span>
          </div>

          {selectedSessions.length > 0 ? (
            <div className="mt-2.5 space-y-2">
              {selectedSessions.map((s) => (
                <Link
                  key={s.id}
                  href={`/summary/${s.id}`}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#0D1219] px-3 py-2 text-xs transition hover:border-slate-700"
                >
                  <div>
                    <span className="font-semibold text-slate-100">
                      {CATEGORY_BY_SLUG[s.primaryCategory as PushUpCategorySlug]?.name ??
                        s.primaryCategory}
                    </span>
                    <span className="ml-2 text-slate-400 tabular-nums">
                      {s.verifiedReps} valid · {s.avgFormQuality}% quality
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-500" />
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">
              No verified sessions logged on this date.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
