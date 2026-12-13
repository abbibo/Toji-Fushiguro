"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CalendarRange, Star } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { PUSHUP_CATEGORIES } from "@/lib/pushup/categories";

export default function CategoriesPage() {
  const { categoryStats } = useApp();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            Push-Up Variation Library
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            All 10 variations are recognized automatically during tracking—no manual mode switching needed. Select any category to inspect step-by-step form instructions, live biomechanical demos, muscle focus, and milestones.
          </p>
        </div>
        <Link
          href="/plans"
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20"
        >
          <CalendarRange className="h-4 w-4" /> Chest & Weekly Plans
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {PUSHUP_CATEGORIES.map((cat) => {
          const stat = categoryStats[cat.slug];
          return (
            <Link
              key={cat.slug}
              href={`/categories/${cat.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0D1219] p-5 transition hover:border-slate-600"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: cat.accentHex }}
                      />
                      <h2 className="text-base font-bold text-white group-hover:text-emerald-400 transition">
                        {cat.name}
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {cat.optimalCameraAngle} · {cat.difficultyLabel}
                    </p>
                  </div>
                  <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-mono text-xs font-bold text-emerald-400">
                    {cat.xpMultiplier}x XP
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-300">
                  {cat.description}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
                  <span className="rounded-md border border-slate-800 bg-[#080B11] px-2 py-0.5 font-mono text-slate-300">
                    Tempo {cat.recommendedTempo}
                  </span>
                  <span className="rounded-md border border-slate-800 bg-[#080B11] px-2 py-0.5 font-mono text-slate-300">
                    Rest {cat.recommendedRestSec}s
                  </span>
                  <span className="rounded-md border border-slate-800 bg-[#080B11] px-2 py-0.5 text-cyan-300">
                    {cat.targetMuscles[0]}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs">
                <div className="flex items-center gap-3 text-slate-300 tabular-nums">
                  <span>
                    <strong className="text-white">{stat.verifiedReps}</strong> reps
                  </span>
                  <span>
                    <strong className="text-white">{stat.xpEarned}</strong> XP
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: cat.difficulty }).map((_, i) => (
                      <Star key={i} className="h-3 w-3 fill-amber-400" />
                    ))}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 font-semibold text-cyan-400">
                  Inspect Rules <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
