"use client";

import React from "react";
import {
  MUSCLE_REGION_LABELS,
  MuscleRegionSlug,
} from "@/lib/pushup/categories";

interface MuscleFocusDiagramProps {
  /** Weight per muscle region in 0..1 (for an exercise) or weekly effective sets (for a plan). */
  weights: Partial<Record<MuscleRegionSlug, number>>;
  mode?: "intensity" | "weekly_sets";
  compact?: boolean;
}

const REGIONS: MuscleRegionSlug[] = [
  "upper_chest",
  "mid_chest",
  "lower_chest",
  "front_delts",
  "triceps",
  "serratus",
  "core",
];

function resolveLevel(
  val: number,
  maxVal: number,
  mode: "intensity" | "weekly_sets"
): 0 | 1 | 2 | 3 | 4 {
  if (val <= 0 || maxVal <= 0) return 0;
  const ratio = mode === "intensity" ? val : val / maxVal;
  if (ratio >= 0.85) return 4;
  if (ratio >= 0.6) return 3;
  if (ratio >= 0.35) return 2;
  return 1;
}

function fillForLevel(level: 0 | 1 | 2 | 3 | 4): string {
  switch (level) {
    case 4:
      return "#10B981"; // Primary focus: emerald-500
    case 3:
      return "#22D3EE"; // Strong secondary: cyan-400
    case 2:
      return "rgba(34, 211, 238, 0.45)";
    case 1:
      return "rgba(16, 185, 129, 0.25)";
    default:
      return "#1E293B"; // slate-800
  }
}

export function MuscleFocusDiagram({
  weights,
  mode = "intensity",
  compact = false,
}: MuscleFocusDiagramProps) {
  const maxVal = Math.max(
    0.01,
    ...REGIONS.map((r) => weights[r] ?? 0)
  );

  const levelOf = (slug: MuscleRegionSlug) =>
    resolveLevel(weights[slug] ?? 0, maxVal, mode);

  const ranked = REGIONS.filter((r) => (weights[r] ?? 0) > 0).sort(
    (a, b) => (weights[b] ?? 0) - (weights[a] ?? 0)
  );

  return (
    <div
      className={`grid items-center gap-4 ${
        compact ? "grid-cols-[120px_1fr]" : "sm:grid-cols-[180px_1fr]"
      }`}
    >
      {/* Stylized Anterior Upper-Body Biomechanical Muscle Map */}
      <div className="flex flex-col items-center rounded-xl border border-slate-800 bg-[#080B11] p-3">
        <svg
          viewBox="0 0 180 210"
          className={compact ? "h-36 w-28" : "h-48 w-40"}
          role="img"
          aria-label="Upper-body muscle activation diagram"
        >
          {/* Head & Neck Silhouette */}
          <circle cx="90" cy="22" r="13" fill="#0F172A" stroke="#334155" strokeWidth="1.5" />
          <path d="M80 35 L100 35 L104 48 L76 48 Z" fill="#0F172A" stroke="#334155" strokeWidth="1.2" />

          {/* Upper Torso Outline */}
          <path
            d="M44 54 Q90 44 136 54 L128 118 L122 182 L58 182 L52 118 Z"
            fill="#0B111B"
            stroke="#1E293B"
            strokeWidth="1.5"
          />

          {/* Anterior Deltoids (Left & Right) */}
          <path
            d="M35 60 Q45 48 58 55 L56 80 Q40 82 33 70 Z"
            fill={fillForLevel(levelOf("front_delts"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Anterior Deltoids</title>
          </path>
          <path
            d="M145 60 Q135 48 122 55 L124 80 Q140 82 147 70 Z"
            fill={fillForLevel(levelOf("front_delts"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Anterior Deltoids</title>
          </path>

          {/* Upper Chest (Clavicular Pecs) */}
          <path
            d="M58 54 L89 58 L89 70 L56 67 Z"
            fill={fillForLevel(levelOf("upper_chest"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Upper Chest (Clavicular)</title>
          </path>
          <path
            d="M122 54 L91 58 L91 70 L124 67 Z"
            fill={fillForLevel(levelOf("upper_chest"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Upper Chest (Clavicular)</title>
          </path>

          {/* Mid Chest (Sternal Pecs) */}
          <path
            d="M56 68 L89 71 L89 86 L55 83 Z"
            fill={fillForLevel(levelOf("mid_chest"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Mid Chest (Sternal)</title>
          </path>
          <path
            d="M124 68 L91 71 L91 86 L125 83 Z"
            fill={fillForLevel(levelOf("mid_chest"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Mid Chest (Sternal)</title>
          </path>

          {/* Lower Chest (Costal Pecs) */}
          <path
            d="M55 84 L89 87 L87 98 Q66 100 56 93 Z"
            fill={fillForLevel(levelOf("lower_chest"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Lower Chest (Costal)</title>
          </path>
          <path
            d="M125 84 L91 87 L93 98 Q114 100 124 93 Z"
            fill={fillForLevel(levelOf("lower_chest"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Lower Chest (Costal)</title>
          </path>

          {/* Triceps (Lateral/Posterior Arm Edge) */}
          <path
            d="M27 72 L38 74 L35 118 L24 114 Z"
            fill={fillForLevel(levelOf("triceps"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Triceps Brachii</title>
          </path>
          <path
            d="M153 72 L142 74 L145 118 L156 114 Z"
            fill={fillForLevel(levelOf("triceps"))}
            stroke="#05070B"
            strokeWidth="1.2"
          >
            <title>Triceps Brachii</title>
          </path>

          {/* Forearms Silhouette */}
          <path d="M24 118 L36 120 L31 162 L21 160 Z" fill="#0F172A" stroke="#334155" strokeWidth="1" />
          <path d="M156 118 L144 120 L149 162 L159 160 Z" fill="#0F172A" stroke="#334155" strokeWidth="1" />

          {/* Serratus Anterior Slips */}
          <path
            d="M52 98 L64 104 L62 126 L53 120 Z"
            fill={fillForLevel(levelOf("serratus"))}
            stroke="#05070B"
            strokeWidth="1"
          >
            <title>Serratus Anterior</title>
          </path>
          <path
            d="M128 98 L116 104 L118 126 L127 120 Z"
            fill={fillForLevel(levelOf("serratus"))}
            stroke="#05070B"
            strokeWidth="1"
          >
            <title>Serratus Anterior</title>
          </path>

          {/* Core / Abdominals */}
          <rect
            x="70"
            y="104"
            width="18"
            height="18"
            rx="4"
            fill={fillForLevel(levelOf("core"))}
            stroke="#05070B"
            strokeWidth="1"
          />
          <rect
            x="92"
            y="104"
            width="18"
            height="18"
            rx="4"
            fill={fillForLevel(levelOf("core"))}
            stroke="#05070B"
            strokeWidth="1"
          />
          <rect
            x="70"
            y="125"
            width="18"
            height="18"
            rx="4"
            fill={fillForLevel(levelOf("core"))}
            stroke="#05070B"
            strokeWidth="1"
          />
          <rect
            x="92"
            y="125"
            width="18"
            height="18"
            rx="4"
            fill={fillForLevel(levelOf("core"))}
            stroke="#05070B"
            strokeWidth="1"
          />
          <rect
            x="72"
            y="146"
            width="36"
            height="22"
            rx="6"
            fill={fillForLevel(levelOf("core"))}
            stroke="#05070B"
            strokeWidth="1"
          />
        </svg>

        <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-400">
          <span>Low</span>
          {[0, 1, 2, 3, 4].map((lv) => (
            <span
              key={lv}
              className="h-2.5 w-2.5 rounded-sm border border-slate-900"
              style={{ backgroundColor: fillForLevel(lv as 0 | 1 | 2 | 3 | 4) }}
            />
          ))}
          <span>Primary</span>
        </div>
      </div>

      {/* Quantitative Muscle Breakdown Bars */}
      <div className="space-y-2">
        {ranked.map((region) => {
          const val = weights[region] ?? 0;
          const pct =
            mode === "intensity"
              ? Math.round(val * 100)
              : Math.min(100, Math.round((val / maxVal) * 100));
          const lv = levelOf(region);
          return (
            <div key={region} className="space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200">
                  {MUSCLE_REGION_LABELS[region]}
                </span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {mode === "intensity" ? `${pct}%` : `${val.toFixed(1)} eff. sets`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(8, pct)}%`,
                    backgroundColor: fillForLevel(lv),
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
