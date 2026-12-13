"use client";

import React, { useState } from "react";
import { Bell, BellRing, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ReminderRule, ReminderType } from "@/lib/storage/types";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function RemindersPage() {
  const { reminders, setReminders, triggerTestAlarm } = useApp();
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported"
  );

  const [title, setTitle] = useState("Hourly 10 Push-Ups");
  const [type, setType] = useState<ReminderType>("interval");
  const [targetReps, setTargetReps] = useState(10);
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [timeOfDay, setTimeOfDay] = useState("09:00");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [quietStart, setQuietStart] = useState("22:00");
  const [quietEnd, setQuietEnd] = useState("07:00");
  const [restCooldown, setRestCooldown] = useState(20);
  const [activeDays, setActiveDays] = useState<number[]>([1, 2, 3, 4, 5]);

  const requestNotifPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifStatus("unsupported");
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
  };

  const toggleDay = (d: number) => {
    setActiveDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()
    );
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const newRule: ReminderRule = {
      id: `rem-${Date.now()}`,
      title: title.trim() || "Push-Up Reminder",
      type,
      targetReps: Math.max(1, targetReps),
      intervalMinutes: Math.max(5, intervalMinutes),
      timeOfDay,
      oneTimeDate: new Date().toISOString().slice(0, 10),
      startTime,
      endTime,
      activeDays: activeDays.length > 0 ? activeDays : [0, 1, 2, 3, 4, 5, 6],
      quietStart,
      quietEnd,
      restCooldownMinutes: Math.max(0, restCooldown),
      enabled: true,
      lastTriggeredAt: null,
      snoozedUntil: null,
    };
    setReminders([newRule, ...reminders]);
  };

  const toggleRule = (id: string) => {
    setReminders(
      reminders.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const deleteRule = (id: string) => {
    setReminders(reminders.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            Smart Reminders & Alarm System
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure one-time, daily, custom, or hourly interval push-up alarms with quiet hours and post-workout rest cooldowns.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void requestNotifPermission()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0D1219] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Bell className="h-4 w-4 text-emerald-400" />
          Browser Notifications: {notifStatus}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* Create New Reminder Form */}
        <form
          onSubmit={handleAddRule}
          className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4"
        >
          <h2 className="text-base font-bold text-white">
            Create Reminder Schedule
          </h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-300" htmlFor="rem-title">
                Reminder Label
              </label>
              <input
                id="rem-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300" htmlFor="rem-type">
                Reminder Type
              </label>
              <select
                id="rem-type"
                value={type}
                onChange={(e) => setType(e.target.value as ReminderType)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
              >
                <option value="interval">Interval-Based (e.g. Every Hour)</option>
                <option value="daily">Daily Schedule</option>
                <option value="custom">Custom Days Schedule</option>
                <option value="one_time">One-Time Reminder</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-300" htmlFor="rem-reps">
                Target Reps per Alarm
              </label>
              <input
                id="rem-reps"
                type="number"
                min={1}
                max={200}
                value={targetReps}
                onChange={(e) => setTargetReps(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
              />
            </div>

            {type === "interval" ? (
              <>
                <div>
                  <label className="block text-xs text-slate-300" htmlFor="rem-int">
                    Repeat Every (Minutes)
                  </label>
                  <input
                    id="rem-int"
                    type="number"
                    min={5}
                    max={480}
                    value={intervalMinutes}
                    onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300" htmlFor="rem-cool">
                    Rest Cooldown (Minutes)
                  </label>
                  <input
                    id="rem-cool"
                    type="number"
                    min={0}
                    max={240}
                    value={restCooldown}
                    onChange={(e) => setRestCooldown(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300" htmlFor="rem-start">
                    Active Window Start
                  </label>
                  <input
                    id="rem-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300" htmlFor="rem-end">
                    Active Window End
                  </label>
                  <input
                    id="rem-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs text-slate-300" htmlFor="rem-time">
                  Alarm Time
                </label>
                <input
                  id="rem-time"
                  type="time"
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-300" htmlFor="rem-qstart">
                Quiet Hours Start
              </label>
              <input
                id="rem-qstart"
                type="time"
                value={quietStart}
                onChange={(e) => setQuietStart(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300" htmlFor="rem-qend">
                Quiet Hours End
              </label>
              <input
                id="rem-qend"
                type="time"
                value={quietEnd}
                onChange={(e) => setQuietEnd(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-300">Active Days</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {DAY_LABELS.map((lbl, idx) => {
                const active = activeDays.includes(idx);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      active
                        ? "bg-emerald-500 text-slate-950"
                        : "border border-slate-700 bg-[#080B11] text-slate-400"
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" /> Add Smart Reminder
          </button>
        </form>

        {/* Active Reminder Rules */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-white">
            Configured Alarms ({reminders.length})
          </h2>
          {reminders.map((rule) => (
            <div
              key={rule.id}
              className="rounded-2xl border border-slate-800 bg-[#0D1219] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">
                      {rule.title}
                    </span>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-cyan-300">
                      {rule.type.replace("_", " ")}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {rule.targetReps} push-ups ·{" "}
                    {rule.type === "interval"
                      ? `Every ${rule.intervalMinutes} min (${rule.startTime}–${rule.endTime})`
                      : `At ${rule.timeOfDay}`}{" "}
                    · Quiet {rule.quietStart}–{rule.quietEnd}
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={() => toggleRule(rule.id)}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <span className="text-slate-300">
                    {rule.enabled ? "On" : "Off"}
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => triggerTestAlarm(rule)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-semibold text-emerald-300 hover:bg-emerald-500/20"
                >
                  <BellRing className="h-3.5 w-3.5" /> Test Alarm Actions
                </button>
                <button
                  type="button"
                  onClick={() => deleteRule(rule.id)}
                  aria-label={`Delete ${rule.title}`}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
