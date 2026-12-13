"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Camera, ChevronRight, History } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import {
  CATEGORY_BY_SLUG,
  PUSHUP_CATEGORIES,
  PushUpCategorySlug,
} from "@/lib/pushup/categories";

export default function WorkoutHistoryPage() {
  const { sessions } = useApp();
  const [categoryFilter, setCategoryFilter] = useState<
    PushUpCategorySlug | "all"
  >("all");

  const filtered = useMemo(() => {
    if (categoryFilter === "all") return sessions;
    return sessions.filter(
      (s) =>
        s.primaryCategory === categoryFilter ||
        (s.categoryBreakdown[categoryFilter] ?? 0) > 0
    );
  }, [categoryFilter, sessions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Workout History</h1>
          <p className="mt-1 text-sm text-slate-400">
            Complete local log of camera-verified and simulated sessions.
          </p>
        </div>

        <select
          aria-label="Filter workout history by category"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as PushUpCategorySlug | "all")
          }
          className="rounded-xl border border-slate-700 bg-[#0D1219] px-3 py-2 text-xs text-white"
        >
          <option value="all">All Push-Up Categories</option>
          {PUSHUP_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0D1219] p-10 text-center">
          <History className="mx-auto h-10 w-10 text-slate-600" />
          <h2 className="mt-3 text-base font-bold text-white">
            No matching workout sessions
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Launch AI Camera Tracking to log your first verified set.
          </p>
          <Link
            href="/track"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
          >
            <Camera className="h-4 w-4" /> Start AI Tracking
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((session) => {
            const spec =
              CATEGORY_BY_SLUG[session.primaryCategory as PushUpCategorySlug] ??
              CATEGORY_BY_SLUG.standard;
            return (
              <Link
                key={session.id}
                href={`/summary/${session.id}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0D1219] p-4 transition hover:border-slate-600"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: spec.accentHex }}
                    />
                    <span className="text-sm font-bold text-white">
                      {spec.name}
                    </span>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] uppercase text-slate-300">
                      {session.source}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    {new Date(session.startedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-6 text-xs tabular-nums">
                  <div>
                    <p className="text-slate-400">Verified</p>
                    <p className="font-mono text-base font-bold text-emerald-400">
                      {session.verifiedReps}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Rejected</p>
                    <p className="font-mono text-base font-bold text-rose-400">
                      {session.rejectedReps}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Form</p>
                    <p className="font-mono text-base font-bold text-white">
                      {session.avgFormQuality}%
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">XP</p>
                    <p className="font-mono text-base font-bold text-cyan-400">
                      +{session.xpEarned}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-slate-500" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
