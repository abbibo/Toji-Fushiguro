import { describe, expect, it } from "vitest";
import {
  buildContributionCalendar,
  calculatePowerScore,
  calculateRepXp,
  evaluateAchievements,
  resolvePowerTier,
  WorkoutSessionDTO,
} from "@/lib/pushup/gamification";
import { shouldReminderFire } from "@/lib/storage/reminderScheduler";
import { ReminderRule } from "@/lib/storage/types";

describe("Gamification, Achievements & Contribution Heatmap", () => {
  it("calculates balanced difficulty XP with anti-farming diminishing curve", () => {
    const stdXp = calculateRepXp("standard", 90, 0);
    const diamondXp = calculateRepXp("diamond", 90, 0);
    const farmedXp = calculateRepXp("diamond", 90, 300);

    expect(diamondXp).toBeGreaterThan(stdXp);
    expect(farmedXp).toBeLessThan(diamondXp);
  });

  it("maps Power Score accurately across Beginner to Legend tiers", () => {
    expect(resolvePowerTier(0).currentTier.name).toBe("Beginner");
    expect(resolvePowerTier(600).currentTier.name).toBe("Bronze");
    expect(resolvePowerTier(4200).currentTier.name).toBe("Gold");
    expect(resolvePowerTier(80000).currentTier.name).toBe("Legend");

    const score = calculatePowerScore({
      totalXp: 2000,
      activeStreakDays: 10,
      avgFormQuality: 90,
      completedAchievements: 3,
    });
    expect(score).toBeGreaterThan(2500);
  });

  it("evaluates global & category achievements and computes contribution streaks", () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    const makeSession = (id: string, date: Date, reps: number): WorkoutSessionDTO => ({
      id,
      startedAt: date.toISOString(),
      endedAt: date.toISOString(),
      verifiedReps: reps,
      rejectedReps: 0,
      avgFormQuality: 94,
      xpEarned: reps * 12,
      primaryCategory: "standard",
      categoryBreakdown: { standard: reps },
      reps: Array.from({ length: reps }, (_, idx) => ({
        id: `${id}-r-${idx}`,
        repNumber: idx + 1,
        category: "standard",
        isValid: true,
        rejectionReason: null,
        correctiveTip: null,
        formQualityScore: 94,
        minElbowAngleDeg: 82,
        avgPlankAngleDeg: 174,
        classificationConfidence: 0.95,
        durationMs: 1700,
      })),
      source: "camera",
    });

    const sessions = [makeSession("s1", today, 15), makeSession("s2", yesterday, 12)];
    const calendar = buildContributionCalendar(sessions, "all", 30, today);
    expect(calendar.currentStreak).toBe(2);
    expect(calendar.todayReps).toBe(15);
    expect(calendar.weekReps).toBe(27);

    const achs = evaluateAchievements(sessions, {
      currentStreak: calendar.currentStreak,
      longestStreak: calendar.longestStreak,
    });
    const firstSession = achs.find((a) => a.id === "global-first-session");
    const perfectStreak = achs.find((a) => a.id === "global-perfect-form-streak");
    const std20 = achs.find((a) => a.id === "cat-standard-20");

    expect(firstSession?.status).toBe("completed");
    expect(perfectStreak?.status).toBe("completed");
    expect(std20?.status).toBe("completed");
  });
});

describe("Smart Reminder Scheduler", () => {
  const baseRule: ReminderRule = {
    id: "r1",
    title: "Hourly 10",
    type: "interval",
    targetReps: 10,
    intervalMinutes: 60,
    timeOfDay: "09:00",
    oneTimeDate: "2026-12-14",
    startTime: "09:00",
    endTime: "18:00",
    activeDays: [1, 2, 3, 4, 5], // Mon-Fri
    quietStart: "22:00",
    quietEnd: "07:00",
    restCooldownMinutes: 20,
    enabled: true,
    lastTriggeredAt: null,
    snoozedUntil: null,
  };

  it("fires inside active weekday window and respects quiet hours & rest cooldown", () => {
    // Monday 2026-12-14 10:30 local
    const mondayMorning = new Date(2026, 11, 14, 10, 30, 0);
    expect(shouldReminderFire(baseRule, mondayMorning, null)).toBe(true);

    // Recent workout 10 mins ago -> blocked by 20-min cooldown
    const tenMinAgo = new Date(mondayMorning.getTime() - 10 * 60000).toISOString();
    expect(shouldReminderFire(baseRule, mondayMorning, tenMinAgo)).toBe(false);

    // Sunday -> blocked by activeDays
    const sundayMorning = new Date(2026, 11, 13, 10, 30, 0);
    expect(shouldReminderFire(baseRule, sundayMorning, null)).toBe(false);

    // Late night 23:15 -> blocked by overnight quiet hours & active window
    const lateNight = new Date(2026, 11, 14, 23, 15, 0);
    expect(shouldReminderFire(baseRule, lateNight, null)).toBe(false);
  });
});
