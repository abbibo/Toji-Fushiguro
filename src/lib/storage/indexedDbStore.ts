import { PushUpCategorySlug } from "../pushup/categories";
import { calculateRepXp, WorkoutSessionDTO } from "../pushup/gamification";
import { createDefaultTrainingState } from "../training/plans";
import { TrainingProgressState } from "../training/types";
import { createDefaultReminders } from "./reminderScheduler";
import { AppSettings, ExportBundle, ReminderRule, UserProfile } from "./types";

const DB_NAME = "apexform_db";
const DB_VERSION = 1;
const STORE_META = "meta";
const STORE_SESSIONS = "sessions";
const LS_FALLBACK_KEY = "apexform_fallback_v1";

export const DEFAULT_PROFILE: UserProfile = {
  id: "local-athlete-1",
  displayName: "Athlete",
  handle: "apex_athlete",
  experienceLevel: "intermediate",
  dailyGoalReps: 40,
  weeklyGoalDays: 5,
  onboardingCompleted: false,
  createdAt: "",
};

export const DEFAULT_SETTINGS: AppSettings = {
  mirrorVideo: true,
  showReferenceGhost: true,
  showElbowAngles: true,
  audioCoaching: true,
  voiceCoaching: false,
  preferredDelegate: "AUTO",
  modelComplexity: "full",
  enableOpenCvDiagnostics: true,
  cameraConsentGranted: false,
  mediaPipeTelemetryConsent: false,
  selectedCameraId: "",
  activeCategoryFilter: "all",
};

interface PersistedState {
  profile: UserProfile;
  settings: AppSettings;
  reminders: ReminderRule[];
  sessions: WorkoutSessionDTO[];
  training: TrainingProgressState;
}

function readFallback(): PersistedState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedState;
  } catch {
    return null;
  }
}

function writeFallback(state: PersistedState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
          db.createObjectStore(STORE_SESSIONS, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadPersistedState(): Promise<PersistedState> {
  const todayIso = new Date().toISOString();
  const defaultTraining = createDefaultTrainingState(todayIso.slice(0, 10));
  const defaultState: PersistedState = {
    profile: { ...DEFAULT_PROFILE, createdAt: todayIso },
    settings: { ...DEFAULT_SETTINGS },
    reminders: createDefaultReminders(todayIso.slice(0, 10)),
    sessions: [],
    training: defaultTraining,
  };

  const db = await openDb();
  if (!db) {
    const fb = readFallback();
    if (!fb) return defaultState;
    return {
      ...defaultState,
      ...fb,
      training: { ...defaultTraining, ...(fb.training ?? {}) },
    };
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_META, STORE_SESSIONS], "readonly");
      const metaStore = tx.objectStore(STORE_META);
      const sessStore = tx.objectStore(STORE_SESSIONS);

      const profileReq = metaStore.get("profile");
      const settingsReq = metaStore.get("settings");
      const remindersReq = metaStore.get("reminders");
      const trainingReq = metaStore.get("training");
      const sessionsReq = sessStore.getAll();

      tx.oncomplete = () => {
        const profile =
          (profileReq.result as { value?: UserProfile } | undefined)?.value ??
          defaultState.profile;
        const settings = {
          ...defaultState.settings,
          ...((settingsReq.result as { value?: Partial<AppSettings> } | undefined)
            ?.value ?? {}),
        };
        const reminders =
          (remindersReq.result as { value?: ReminderRule[] } | undefined)?.value ??
          defaultState.reminders;
        const training = {
          ...defaultTraining,
          ...((trainingReq.result as { value?: Partial<TrainingProgressState> } | undefined)
            ?.value ?? {}),
        };
        const sessions = ((sessionsReq.result as WorkoutSessionDTO[]) ?? []).sort(
          (a, b) =>
            new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
        );
        db.close();
        resolve({ profile, settings, reminders, sessions, training });
      };

      tx.onerror = () => {
        db.close();
        const fb = readFallback();
        resolve(
          fb
            ? { ...defaultState, ...fb, training: { ...defaultTraining, ...(fb.training ?? {}) } }
            : defaultState
        );
      };
    } catch {
      db.close();
      const fb = readFallback();
      resolve(
        fb
          ? { ...defaultState, ...fb, training: { ...defaultTraining, ...(fb.training ?? {}) } }
          : defaultState
      );
    }
  });
}

export async function savePersistedMeta(
  profile: UserProfile,
  settings: AppSettings,
  reminders: ReminderRule[],
  training?: TrainingProgressState
): Promise<void> {
  const fallback = readFallback() ?? {
    profile,
    settings,
    reminders,
    sessions: [],
    training: training ?? createDefaultTrainingState(),
  };
  const nextTraining = training ?? fallback.training ?? createDefaultTrainingState();
  writeFallback({ ...fallback, profile, settings, reminders, training: nextTraining });

  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, "readwrite");
      const store = tx.objectStore(STORE_META);
      store.put({ key: "profile", value: profile });
      store.put({ key: "settings", value: settings });
      store.put({ key: "reminders", value: reminders });
      if (training) {
        store.put({ key: "training", value: training });
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function saveWorkoutSession(
  session: WorkoutSessionDTO
): Promise<void> {
  const fallback = readFallback();
  if (fallback) {
    const nextSessions = [
      session,
      ...fallback.sessions.filter((s) => s.id !== session.id),
    ];
    writeFallback({ ...fallback, sessions: nextSessions });
  }

  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SESSIONS, "readwrite");
      tx.objectStore(STORE_SESSIONS).put(session);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function wipeAllLocalData(): Promise<void> {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(LS_FALLBACK_KEY);
    if ("indexedDB" in window) {
      await new Promise<void>((resolve) => {
        const req = window.indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    }
  }
}

export function buildExportBundle(state: PersistedState): ExportBundle {
  return {
    exportedAt: new Date().toISOString(),
    appVersion: "2.1.0",
    profile: state.profile,
    settings: state.settings,
    sessions: state.sessions,
    reminders: state.reminders,
    training: state.training,
  };
}

/**
 * Generates realistic multi-week sample workout history on explicit user opt-in
 * so evaluators can explore analytics, heatmaps, tiers, and summaries right away.
 */
export function generateSampleSessions(): WorkoutSessionDTO[] {
  const plan: Array<{
    daysAgo: number;
    category: PushUpCategorySlug;
    verified: number;
    rejected: number;
    quality: number;
  }> = [
    { daysAgo: 21, category: "standard", verified: 18, rejected: 3, quality: 84 },
    { daysAgo: 19, category: "incline", verified: 22, rejected: 1, quality: 91 },
    { daysAgo: 17, category: "wide", verified: 16, rejected: 2, quality: 86 },
    { daysAgo: 15, category: "standard", verified: 25, rejected: 2, quality: 89 },
    { daysAgo: 13, category: "narrow", verified: 14, rejected: 2, quality: 85 },
    { daysAgo: 11, category: "diamond", verified: 12, rejected: 1, quality: 92 },
    { daysAgo: 9, category: "decline", verified: 15, rejected: 1, quality: 88 },
    { daysAgo: 7, category: "standard", verified: 28, rejected: 1, quality: 93 },
    { daysAgo: 5, category: "pike", verified: 12, rejected: 2, quality: 87 },
    { daysAgo: 3, category: "archer", verified: 10, rejected: 1, quality: 90 },
    { daysAgo: 2, category: "explosive", verified: 12, rejected: 1, quality: 91 },
    { daysAgo: 1, category: "standard", verified: 30, rejected: 0, quality: 95 },
    { daysAgo: 0, category: "diamond", verified: 16, rejected: 1, quality: 93 },
  ];

  const now = new Date();
  return plan
    .map((item, idx) => {
      const start = new Date(now);
      start.setDate(now.getDate() - item.daysAgo);
      start.setHours(8 + (idx % 10), 15, 0, 0);
      const end = new Date(start.getTime() + (item.verified + item.rejected) * 3200);

      let xpEarned = 0;
      const reps = Array.from(
        { length: item.verified + item.rejected },
        (_, repIdx) => {
          const isValid = repIdx < item.verified;
          const q = isValid ? item.quality : 49;
          if (isValid) {
            xpEarned += calculateRepXp(item.category, q, repIdx);
          }
          return {
            id: `sample-rep-${idx}-${repIdx}`,
            repNumber: repIdx + 1,
            category: item.category,
            isValid,
            rejectionReason: isValid ? null : "insufficient_depth",
            correctiveTip: isValid ? null : "Lower your chest further.",
            formQualityScore: q,
            minElbowAngleDeg: isValid ? 83 : 114,
            avgPlankAngleDeg: isValid ? 173 : 158,
            classificationConfidence: 0.91,
            durationMs: isValid ? 1850 : 1200,
          };
        }
      );

      return {
        id: `sample-session-${idx + 1}`,
        startedAt: start.toISOString(),
        endedAt: end.toISOString(),
        verifiedReps: item.verified,
        rejectedReps: item.rejected,
        avgFormQuality: item.quality,
        xpEarned,
        primaryCategory: item.category,
        categoryBreakdown: { [item.category]: item.verified },
        reps,
        source: "simulator" as const,
      };
    })
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
}
