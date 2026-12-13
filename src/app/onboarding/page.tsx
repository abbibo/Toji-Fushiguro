"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { UserProfile } from "@/lib/storage/types";

export default function OnboardingPage() {
  const router = useRouter();
  const { profile, updateProfile, updateSettings } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [experience, setExperience] = useState<UserProfile["experienceLevel"]>(
    profile.experienceLevel
  );
  const [dailyGoal, setDailyGoal] = useState(profile.dailyGoalReps);

  const handleComplete = (destination: "/calibration" | "/track") => {
    updateProfile({
      displayName: displayName.trim() || "Athlete",
      handle: handle.trim().replace(/\s+/g, "_").toLowerCase() || "apex_athlete",
      experienceLevel: experience,
      dailyGoalReps: Math.max(5, Number(dailyGoal) || 30),
      onboardingCompleted: true,
    });
    updateSettings({ mediaPipeTelemetryConsent: true });
    router.push(destination);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
            Step {step} of 3
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-white">
            Welcome to ApexForm AI
          </h1>
        </div>
        <div className="flex gap-2">
          {[1, 2, 3].map((s) => (
            <span
              key={s}
              className={`h-2 w-8 rounded-full ${
                s <= step ? "bg-emerald-500" : "bg-slate-800"
              }`}
            />
          ))}
        </div>
      </div>

      {step === 1 ? (
        <section className="rounded-3xl border border-slate-800 bg-[#0D1219] p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Zero-Manual-Tap Push-Up Coaching
          </div>
          <h2 className="text-xl font-bold text-white">
            Your device camera becomes an intelligent biomechanical coach
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                title: "Automatic Recognition",
                desc: "Detects when you enter plank posture and classifies 10 variations automatically.",
              },
              {
                title: "Strict Form Verification",
                desc: "Evaluates elbow depth, hip alignment, lockout, and flare on every repetition.",
              },
              {
                title: "100% Local Processing",
                desc: "MediaPipe & OpenCV run inside a browser Web Worker—video never leaves your device.",
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-2xl border border-slate-800 bg-[#080B11] p-4"
              >
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <h3 className="mt-2 text-sm font-bold text-white">{card.title}</h3>
                <p className="mt-1 text-xs text-slate-400">{card.desc}</p>
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Continue <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="rounded-3xl border border-slate-800 bg-[#0D1219] p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
            <Target className="h-3.5 w-3.5" />
            Athlete Profile & Daily Goal
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-300" htmlFor="onb-name">
                Display Name
              </label>
              <input
                id="onb-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3.5 py-2.5 text-sm text-white"
                placeholder="Your name"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300" htmlFor="onb-handle">
                Leaderboard Handle
              </label>
              <input
                id="onb-handle"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3.5 py-2.5 text-sm text-white"
                placeholder="apex_athlete"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300" htmlFor="onb-exp">
                Experience Level
              </label>
              <select
                id="onb-exp"
                value={experience}
                onChange={(e) =>
                  setExperience(e.target.value as UserProfile["experienceLevel"])
                }
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3.5 py-2.5 text-sm text-white"
              >
                <option value="beginner">Beginner (Building Knee/Incline Base)</option>
                <option value="intermediate">Intermediate (Standard & Wide Sets)</option>
                <option value="advanced">Advanced (Diamond, Decline & Pike)</option>
                <option value="elite">Elite (Archer & Explosive Plyo)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300" htmlFor="onb-goal">
                Daily Verified Rep Goal
              </label>
              <input
                id="onb-goal"
                type="number"
                min={5}
                max={500}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
          </div>
          <div className="flex justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Next: Camera Placement <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="rounded-3xl border border-slate-800 bg-[#0D1219] p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Optimal Setup & Privacy Disclosure
          </div>
          <h2 className="text-xl font-bold text-white">
            Position camera at a 45° front-side angle
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-300">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Place your device ~1.8–2.5 meters away at low floor/shin height angled ~45° so both hand width and plank body alignment are visible.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Ensure shoulders, elbows, wrists, hips, knees, and ankles stay inside the frame.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <span>
                Video frames stay strictly on-device. MediaPipe SDK runtime may report anonymized API utilization metrics per library terms.
              </span>
            </li>
          </ul>
          <div className="flex flex-wrap justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
            >
              Back
            </button>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => handleComplete("/calibration")}
                className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/20"
              >
                Run Calibration Check
              </button>
              <button
                type="button"
                onClick={() => handleComplete("/track")}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Camera className="h-4 w-4" />
                Save & Start Tracking
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
