import { ReminderRule } from "./types";

function parseMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  return h * 60 + m;
}

export function isTimeInWindow(
  currentMinutes: number,
  startHHMM: string,
  endHHMM: string
): boolean {
  const start = parseMinutes(startHHMM);
  const end = parseMinutes(endHHMM);
  if (start <= end) {
    return currentMinutes >= start && currentMinutes <= end;
  }
  // Overnight window (e.g., 22:00 -> 07:00)
  return currentMinutes >= start || currentMinutes <= end;
}

export function shouldReminderFire(
  rule: ReminderRule,
  now: Date,
  lastWorkoutEndedAtIso: string | null
): boolean {
  if (!rule.enabled) return false;

  const nowMs = now.getTime();
  if (rule.snoozedUntil && new Date(rule.snoozedUntil).getTime() > nowMs) {
    return false;
  }

  // Respect rest period cooldown after recent workout
  if (lastWorkoutEndedAtIso && rule.restCooldownMinutes > 0) {
    const elapsedMin =
      (nowMs - new Date(lastWorkoutEndedAtIso).getTime()) / 60000;
    if (elapsedMin >= 0 && elapsedMin < rule.restCooldownMinutes) {
      return false;
    }
  }

  const dayOfWeek = now.getDay();
  if (rule.type !== "one_time" && !rule.activeDays.includes(dayOfWeek)) {
    return false;
  }

  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  // Respect quiet hours
  if (
    rule.quietStart &&
    rule.quietEnd &&
    rule.quietStart !== rule.quietEnd &&
    isTimeInWindow(currentMinutes, rule.quietStart, rule.quietEnd)
  ) {
    return false;
  }

  const lastTrigMs = rule.lastTriggeredAt
    ? new Date(rule.lastTriggeredAt).getTime()
    : null;

  if (rule.type === "interval") {
    if (!isTimeInWindow(currentMinutes, rule.startTime, rule.endTime)) {
      return false;
    }
    if (!lastTrigMs) return true;
    const elapsedSinceTriggerMin = (nowMs - lastTrigMs) / 60000;
    return elapsedSinceTriggerMin >= Math.max(5, rule.intervalMinutes);
  }

  const targetMin = parseMinutes(rule.timeOfDay);
  const matchedMinute =
    currentMinutes >= targetMin && currentMinutes <= targetMin + 1;

  if (rule.type === "one_time") {
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;
    if (rule.oneTimeDate !== todayStr) return false;
    if (lastTrigMs) return false;
    return matchedMinute;
  }

  // daily or custom: prevent firing twice in the same calendar day
  if (lastTrigMs) {
    const prevDate = new Date(lastTrigMs);
    if (
      prevDate.getFullYear() === now.getFullYear() &&
      prevDate.getMonth() === now.getMonth() &&
      prevDate.getDate() === now.getDate()
    ) {
      return false;
    }
  }

  return matchedMinute;
}

export function createDefaultReminders(defaultDate = ""): ReminderRule[] {
  return [
    {
      id: "rem-desk-hourly",
      title: "Hourly Desk Push-Up Micro-Set",
      type: "interval",
      targetReps: 10,
      intervalMinutes: 60,
      timeOfDay: "09:00",
      oneTimeDate: defaultDate,
      startTime: "09:00",
      endTime: "18:00",
      activeDays: [1, 2, 3, 4, 5],
      quietStart: "22:00",
      quietEnd: "07:00",
      restCooldownMinutes: 20,
      enabled: false,
      lastTriggeredAt: null,
      snoozedUntil: null,
    },
    {
      id: "rem-evening-anchor",
      title: "Daily Form Anchor Session",
      type: "daily",
      targetReps: 25,
      intervalMinutes: 1440,
      timeOfDay: "19:30",
      oneTimeDate: defaultDate,
      startTime: "07:00",
      endTime: "21:30",
      activeDays: [0, 1, 2, 3, 4, 5, 6],
      quietStart: "22:30",
      quietEnd: "07:00",
      restCooldownMinutes: 30,
      enabled: true,
      lastTriggeredAt: null,
      snoozedUntil: null,
    },
  ];
}
