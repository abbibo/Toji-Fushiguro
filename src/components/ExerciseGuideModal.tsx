"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Camera, ShieldAlert, Wind, X } from "lucide-react";
import { getCategorySpec, PushUpCategorySlug } from "@/lib/pushup/categories";
import { ExerciseDemoPlayer } from "./ExerciseDemoPlayer";
import { MuscleFocusDiagram } from "./MuscleFocusDiagram";

interface ExerciseGuideModalProps {
  slug: PushUpCategorySlug;
  titleOverride?: string;
  tempo?: string;
  targetReps?: number;
  restSec?: number;
  onClose: () => void;
}

export function ExerciseGuideModal({
  slug,
  titleOverride,
  tempo,
  targetReps,
  restSec,
  onClose,
}: ExerciseGuideModalProps) {
  const spec = getCategorySpec(slug);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${spec.name} Form Guide`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-700 bg-[#0D1219] p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: spec.accentHex }}
              />
              <h2 className="text-lg font-extrabold text-white">
                {titleOverride ?? spec.name}
              </h2>
              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                {spec.difficultyLabel} · {spec.xpMultiplier}x XP
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {spec.equipmentRequired} · Optimal View: {spec.optimalCameraAngle} · Rest:{" "}
              {restSec ?? spec.recommendedRestSec}s
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exercise guide"
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ExerciseDemoPlayer
          slug={slug}
          tempo={tempo ?? spec.recommendedTempo}
          targetReps={targetReps ?? 10}
          compact
        />

        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Step-by-Step Form Instructions
            </h3>
            <ol className="space-y-2 text-xs text-slate-200">
              {spec.steps.map((step, idx) => (
                <li
                  key={step}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-[#080B11] p-2.5"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-mono text-[11px] font-bold text-emerald-400">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            <div className="flex items-start gap-2 rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-3 text-xs text-cyan-200">
              <Wind className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <div>
                <strong className="text-white">Breathing Pattern:</strong>{" "}
                {spec.breathingCue}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-400">
                Muscle Focus & Activation
              </h3>
              <MuscleFocusDiagram weights={spec.muscleWeights} compact />
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400">
                Form Faults Flagged by AI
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

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                AI Detection Cues
              </h3>
              <ul className="mt-1.5 space-y-1 text-xs text-slate-300">
                {spec.keyDetectionSignals.map((sig) => (
                  <li key={sig} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{sig}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <Link
            href={`/categories/${slug}`}
            onClick={onClose}
            className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
          >
            Open Full Category Rules & Milestones →
          </Link>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Close
            </button>
            <Link
              href="/track"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Camera className="h-3.5 w-3.5" /> Train Live
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
