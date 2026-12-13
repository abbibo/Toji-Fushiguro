"use client";

import React, { useState } from "react";
import { CheckCircle2, User } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { PUSHUP_CATEGORIES } from "@/lib/pushup/categories";
import { UserProfile } from "@/lib/storage/types";

function ProfileForm({
  profile,
  tierName,
  onSave,
}: {
  profile: UserProfile;
  tierName: string;
  onSave: (patch: Partial<UserProfile>) => void;
}) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [experienceLevel, setExperienceLevel] = useState<
    UserProfile["experienceLevel"]
  >(profile.experienceLevel);
  const [dailyGoalReps, setDailyGoalReps] = useState(profile.dailyGoalReps);
  const [savedToast, setSavedToast] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      displayName: displayName.trim() || "Athlete",
      handle: handle.trim().replace(/\s+/g, "_").toLowerCase() || "apex_athlete",
      experienceLevel,
      dailyGoalReps: Math.max(5, Number(dailyGoalReps) || 30),
      onboardingCompleted: true,
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
          <User className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-base font-bold text-white">{profile.displayName}</h2>
          <p className="text-xs text-slate-400">
            @{profile.handle} · {tierName} Tier
          </p>
        </div>
      </div>

      <div>
        <label className="block text-xs text-slate-300" htmlFor="prof-name">
          Display Name
        </label>
        <input
          id="prof-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
        />
      </div>

      <div>
        <label className="block text-xs text-slate-300" htmlFor="prof-handle">
          Handle
        </label>
        <input
          id="prof-handle"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-slate-300" htmlFor="prof-exp">
            Experience
          </label>
          <select
            id="prof-exp"
            value={experienceLevel}
            onChange={(e) =>
              setExperienceLevel(e.target.value as UserProfile["experienceLevel"])
            }
            className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
            <option value="elite">Elite</option>
          </select>
        </div>

        <div>
          <label className="block text-xs text-slate-300" htmlFor="prof-goal">
            Daily Rep Goal
          </label>
          <input
            id="prof-goal"
            type="number"
            min={5}
            max={500}
            value={dailyGoalReps}
            onChange={(e) => setDailyGoalReps(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
          />
        </div>
      </div>

      <button
        type="submit"
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
      >
        Save Profile
      </button>

      {savedToast ? (
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
          <CheckCircle2 className="h-4 w-4" /> Profile saved locally
        </p>
      ) : null}
    </form>
  );
}

export default function ProfilePage() {
  const {
    isHydrated,
    profile,
    updateProfile,
    totalVerifiedReps,
    totalXp,
    avgFormQuality,
    activity,
    tierProgress,
    categoryStats,
    sessions,
  } = useApp();

  const bestSingleSession = sessions.reduce(
    (max, s) => Math.max(max, s.verifiedReps),
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white">
          Athlete Profile & Lifetime Statistics
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Update your profile details, daily rep targets, and review cumulative category mastery.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <ProfileForm
          key={`${isHydrated}-${profile.displayName}-${profile.handle}-${profile.dailyGoalReps}`}
          profile={profile}
          tierName={tierProgress.currentTier.name}
          onSave={updateProfile}
        />

        <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-5">
          <h2 className="text-base font-bold text-white">
            Lifetime Biomechanical Statistics
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
            {[
              { label: "Total Verified", value: totalVerifiedReps.toLocaleString() },
              { label: "Total XP", value: totalXp.toLocaleString() },
              { label: "Avg Form Quality", value: `${avgFormQuality}%` },
              { label: "Best Session", value: `${bestSingleSession} reps` },
              { label: "Longest Streak", value: `${activity.longestStreak} days` },
              { label: "Active Days", value: activity.totalActiveDays },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-slate-800 bg-[#080B11] p-3"
              >
                <p className="text-slate-400">{s.label}</p>
                <p className="mt-1 font-mono text-lg font-black text-white tabular-nums">
                  {s.value}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Volume by Push-Up Variation
            </h3>
            {PUSHUP_CATEGORIES.map((cat) => {
              const count = categoryStats[cat.slug].verifiedReps;
              const pct =
                totalVerifiedReps > 0
                  ? Math.round((count / totalVerifiedReps) * 100)
                  : 0;
              return (
                <div key={cat.slug} className="space-y-1 text-xs">
                  <div className="flex justify-between text-slate-300">
                    <span>{cat.shortName}</span>
                    <span className="font-mono tabular-nums">
                      {count} reps ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: cat.accentHex,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
