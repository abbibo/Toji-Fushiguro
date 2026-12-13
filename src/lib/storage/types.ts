import { PushUpCategorySlug } from "../pushup/categories";
import { WorkoutSessionDTO } from "../pushup/gamification";
import { TrainingProgressState } from "../training/types";

export interface UserProfile {
  id: string;
  displayName: string;
  handle: string;
  experienceLevel: "beginner" | "intermediate" | "advanced" | "elite";
  dailyGoalReps: number;
  weeklyGoalDays: number;
  onboardingCompleted: boolean;
  createdAt: string;
}

export type ReminderType = "one_time" | "daily" | "custom" | "interval";

export interface ReminderRule {
  id: string;
  title: string;
  type: ReminderType;
  targetReps: number;
  intervalMinutes: number; // used for interval type
  timeOfDay: string; // HH:MM for daily/custom/one_time
  oneTimeDate: string; // YYYY-MM-DD for one_time
  startTime: string; // HH:MM active window start
  endTime: string; // HH:MM active window end
  activeDays: number[]; // 0 (Sun)..6 (Sat)
  quietStart: string; // HH:MM
  quietEnd: string; // HH:MM
  restCooldownMinutes: number;
  enabled: boolean;
  lastTriggeredAt: string | null;
  snoozedUntil: string | null;
}

export interface AppSettings {
  mirrorVideo: boolean;
  showReferenceGhost: boolean;
  showElbowAngles: boolean;
  audioCoaching: boolean;
  voiceCoaching: boolean;
  preferredDelegate: "AUTO" | "GPU" | "CPU";
  modelComplexity: "lite" | "full";
  enableOpenCvDiagnostics: boolean;
  cameraConsentGranted: boolean;
  mediaPipeTelemetryConsent: boolean;
  selectedCameraId: string;
  activeCategoryFilter: PushUpCategorySlug | "all";
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  handle: string;
  isCurrentUser: boolean;
  isFriend: boolean;
  verifiedReps: number;
  avgFormQuality: number;
  score: number;
  tierName: string;
  verificationConfidenceAvg: number;
}

export interface ExportBundle {
  exportedAt: string;
  appVersion: string;
  profile: UserProfile;
  settings: AppSettings;
  sessions: WorkoutSessionDTO[];
  reminders: ReminderRule[];
  training?: TrainingProgressState;
}
