"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { Bell, Clock, Play, X } from "lucide-react";
import { PUSHUP_CATEGORIES, PushUpCategorySlug } from "@/lib/pushup/categories";
import {
  AchievementItem,
  ActivitySummary,
  buildContributionCalendar,
  calculatePowerScore,
  evaluateAchievements,
  resolvePowerTier,
  TierProgress,
  WorkoutSessionDTO,
} from "@/lib/pushup/gamification";
import {
  buildExportBundle,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  generateSampleSessions,
  loadPersistedState,
  savePersistedMeta,
  saveWorkoutSession,
  wipeAllLocalData,
} from "@/lib/storage/indexedDbStore";
import {
  createDefaultReminders,
  shouldReminderFire,
} from "@/lib/storage/reminderScheduler";
import {
  AppSettings,
  ReminderRule,
  UserProfile,
} from "@/lib/storage/types";

export interface CategoryProgressSummary {
  slug: PushUpCategorySlug;
  verifiedReps: number;
  xpEarned: number;
  bestSession: number;
  avgQuality: number;
}

interface AppContextValue {
  isHydrated: boolean;
  clientNow: Date | null;
  profile: UserProfile;
  settings: AppSettings;
  reminders: ReminderRule[];
  sessions: WorkoutSessionDTO[];
  activity: ActivitySummary;
  achievements: AchievementItem[];
  powerScore: number;
  tierProgress: TierProgress;
  totalVerifiedReps: number;
  totalXp: number;
  avgFormQuality: number;
  categoryStats: Record<PushUpCategorySlug, CategoryProgressSummary>;
  activeAlarm: ReminderRule | null;
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setReminders: (next: ReminderRule[]) => void;
  addWorkoutSession: (session: WorkoutSessionDTO) => Promise<void>;
  loadSampleHistory: () => Promise<void>;
  exportAllData: () => void;
  resetAllData: () => Promise<void>;
  triggerTestAlarm: (rule: ReminderRule) => void;
  snoozeAlarm: (ruleId: string) => void;
  dismissAlarm: (ruleId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const EMPTY_ACTIVITY: ActivitySummary = {
  days: [],
  currentStreak: 0,
  longestStreak: 0,
  totalActiveDays: 0,
  todayReps: 0,
  weekReps: 0,
  monthReps: 0,
  yearReps: 0,
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isHydrated, setIsHydrated] = useState(false);
  const [clientNow, setClientNow] = useState<Date | null>(null);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [reminders, setRemindersState] = useState<ReminderRule[]>([]);
  const [sessions, setSessions] = useState<WorkoutSessionDTO[]>([]);
  const [activeAlarm, setActiveAlarm] = useState<ReminderRule | null>(null);

  useEffect(() => {
    let active = true;
    loadPersistedState().then((loaded) => {
      if (!active) return;
      setClientNow(new Date());
      setProfile(loaded.profile);
      setSettings(loaded.settings);
      setRemindersState(loaded.reminders);
      setSessions(loaded.sessions);
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const persistMeta = useCallback(
    (nextProfile: UserProfile, nextSettings: AppSettings, nextReminders: ReminderRule[]) => {
      void savePersistedMeta(nextProfile, nextSettings, nextReminders);
    },
    []
  );

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      setProfile((prev) => {
        const next = { ...prev, ...patch };
        persistMeta(next, settings, reminders);
        return next;
      });
    },
    [persistMeta, reminders, settings]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        persistMeta(profile, next, reminders);
        return next;
      });
    },
    [persistMeta, profile, reminders]
  );

  const setReminders = useCallback(
    (next: ReminderRule[]) => {
      setRemindersState(next);
      persistMeta(profile, settings, next);
    },
    [persistMeta, profile, settings]
  );

  const addWorkoutSession = useCallback(async (session: WorkoutSessionDTO) => {
    setSessions((prev) => [session, ...prev.filter((s) => s.id !== session.id)]);
    await saveWorkoutSession(session);
  }, []);

  const loadSampleHistory = useCallback(async () => {
    const samples = generateSampleSessions();
    setSessions(samples);
    for (const s of samples) {
      await saveWorkoutSession(s);
    }
  }, []);

  const exportAllData = useCallback(() => {
    const bundle = buildExportBundle({
      profile,
      settings,
      reminders,
      sessions,
    });
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `apexform-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [profile, reminders, sessions, settings]);

  const resetAllData = useCallback(async () => {
    await wipeAllLocalData();
    setProfile({ ...DEFAULT_PROFILE, createdAt: new Date().toISOString() });
    setSettings({ ...DEFAULT_SETTINGS });
    setRemindersState(createDefaultReminders());
    setSessions([]);
    setActiveAlarm(null);
  }, []);

  const fireAlarm = useCallback((rule: ReminderRule) => {
    setActiveAlarm(rule);
    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        const notif = new Notification(`ApexForm AI: ${rule.title}`, {
          body: `Time for ${rule.targetReps} verified push-ups!`,
          tag: rule.id,
        });
        notif.onclick = () => {
          window.focus();
          router.push(`/track?targetReps=${rule.targetReps}`);
        };
      } catch {
        // Ignore if Notifications are blocked by OS/browser policy
      }
    }
  }, [router]);

  const triggerTestAlarm = useCallback(
    (rule: ReminderRule) => {
      fireAlarm(rule);
    },
    [fireAlarm]
  );

  const snoozeAlarm = useCallback(
    (ruleId: string) => {
      const snoozeUntil = new Date(Date.now() + 10 * 60000).toISOString();
      setActiveAlarm(null);
      setReminders(
        reminders.map((r) =>
          r.id === ruleId ? { ...r, snoozedUntil: snoozeUntil } : r
        )
      );
    },
    [reminders, setReminders]
  );

  const dismissAlarm = useCallback(
    (ruleId: string) => {
      const nowIso = new Date().toISOString();
      setActiveAlarm(null);
      setReminders(
        reminders.map((r) =>
          r.id === ruleId ? { ...r, lastTriggeredAt: nowIso, snoozedUntil: null } : r
        )
      );
    },
    [reminders, setReminders]
  );

  // Background reminder check every 30 seconds
  useEffect(() => {
    if (!isHydrated) return;
    const lastWorkoutEndedAt = sessions[0]?.endedAt ?? null;

    const checkReminders = () => {
      const now = new Date();
      for (const rule of reminders) {
        if (shouldReminderFire(rule, now, lastWorkoutEndedAt)) {
          const updated = reminders.map((r) =>
            r.id === rule.id
              ? { ...r, lastTriggeredAt: now.toISOString(), snoozedUntil: null }
              : r
          );
          setReminders(updated);
          fireAlarm(rule);
          break;
        }
      }
    };

    const timer = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(timer);
  }, [fireAlarm, isHydrated, reminders, sessions, setReminders]);

  const activity = useMemo(
    () =>
      clientNow
        ? buildContributionCalendar(sessions, "all", 364, clientNow)
        : EMPTY_ACTIVITY,
    [clientNow, sessions]
  );

  const achievements = useMemo(
    () =>
      evaluateAchievements(sessions, {
        currentStreak: activity.currentStreak,
        longestStreak: activity.longestStreak,
      }),
    [activity.currentStreak, activity.longestStreak, sessions]
  );

  const derivedMetrics = useMemo(() => {
    let totalVerifiedReps = 0;
    let totalXp = 0;
    let qualitySum = 0;
    let qualityCount = 0;

    const categoryStats = {} as Record<PushUpCategorySlug, CategoryProgressSummary>;
    for (const cat of PUSHUP_CATEGORIES) {
      categoryStats[cat.slug] = {
        slug: cat.slug,
        verifiedReps: 0,
        xpEarned: 0,
        bestSession: 0,
        avgQuality: 0,
      };
    }

    const catQualityAccum: Record<PushUpCategorySlug, { sum: number; count: number }> = {
      standard: { sum: 0, count: 0 },
      wide: { sum: 0, count: 0 },
      narrow: { sum: 0, count: 0 },
      diamond: { sum: 0, count: 0 },
      incline: { sum: 0, count: 0 },
      decline: { sum: 0, count: 0 },
      knee: { sum: 0, count: 0 },
      archer: { sum: 0, count: 0 },
      pike: { sum: 0, count: 0 },
      explosive: { sum: 0, count: 0 },
    };

    for (const s of sessions) {
      totalVerifiedReps += s.verifiedReps;
      totalXp += s.xpEarned;
      if (s.verifiedReps > 0) {
        qualitySum += s.avgFormQuality * s.verifiedReps;
        qualityCount += s.verifiedReps;
      }

      for (const [slug, count] of Object.entries(s.categoryBreakdown)) {
        const key = slug as PushUpCategorySlug;
        if (!categoryStats[key] || typeof count !== "number") continue;
        categoryStats[key].verifiedReps += count;
        if (count > categoryStats[key].bestSession) {
          categoryStats[key].bestSession = count;
        }
        const catMult =
          PUSHUP_CATEGORIES.find((c) => c.slug === key)?.xpMultiplier ?? 1;
        categoryStats[key].xpEarned += Math.round(count * 10 * catMult);
        catQualityAccum[key].sum += s.avgFormQuality * count;
        catQualityAccum[key].count += count;
      }
    }

    for (const cat of PUSHUP_CATEGORIES) {
      const acc = catQualityAccum[cat.slug];
      categoryStats[cat.slug].avgQuality =
        acc.count > 0 ? Math.round(acc.sum / acc.count) : 0;
    }

    const avgFormQuality =
      qualityCount > 0 ? Math.round(qualitySum / qualityCount) : 0;
    const completedAchievements = achievements.filter(
      (a) => a.status === "completed"
    ).length;

    const powerScore = calculatePowerScore({
      totalXp,
      activeStreakDays: activity.currentStreak,
      avgFormQuality,
      completedAchievements,
    });
    const tierProgress = resolvePowerTier(powerScore);

    return {
      totalVerifiedReps,
      totalXp,
      avgFormQuality,
      categoryStats,
      powerScore,
      tierProgress,
    };
  }, [achievements, activity.currentStreak, sessions]);

  const value: AppContextValue = {
    isHydrated,
    clientNow,
    profile,
    settings,
    reminders,
    sessions,
    activity,
    achievements,
    powerScore: derivedMetrics.powerScore,
    tierProgress: derivedMetrics.tierProgress,
    totalVerifiedReps: derivedMetrics.totalVerifiedReps,
    totalXp: derivedMetrics.totalXp,
    avgFormQuality: derivedMetrics.avgFormQuality,
    categoryStats: derivedMetrics.categoryStats,
    activeAlarm,
    updateProfile,
    updateSettings,
    setReminders,
    addWorkoutSession,
    loadSampleHistory,
    exportAllData,
    resetAllData,
    triggerTestAlarm,
    snoozeAlarm,
    dismissAlarm,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      {activeAlarm ? (
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-label="Push-Up Workout Reminder"
          className="fixed bottom-4 right-4 z-50 w-full max-w-sm rounded-2xl border border-emerald-500/40 bg-[#0D1219]/95 p-4 shadow-2xl shadow-emerald-950/50 backdrop-blur-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Smart Push-Up Alarm
                </p>
                <h3 className="text-sm font-semibold text-slate-100">
                  {activeAlarm.title}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissAlarm(activeAlarm.id)}
              aria-label="Dismiss reminder"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-300">
            Target: <strong className="text-white">{activeAlarm.targetReps} verified push-ups</strong>. Camera auto-detects your variation automatically.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const target = activeAlarm.targetReps;
                dismissAlarm(activeAlarm.id);
                router.push(`/track?targetReps=${target}`);
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Play className="h-3.5 w-3.5" /> Start Workout
            </button>
            <button
              type="button"
              onClick={() => snoozeAlarm(activeAlarm.id)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Clock className="h-3.5 w-3.5" /> Snooze 10m
            </button>
            <button
              type="button"
              onClick={() => dismissAlarm(activeAlarm.id)}
              className="rounded-xl border border-slate-800 px-3 py-2 text-xs text-slate-400 hover:bg-slate-900 hover:text-slate-200"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
