"use client";

import React, { useState } from "react";
import { Download, ShieldCheck, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function SettingsPage() {
  const { settings, updateSettings, exportAllData, resetAllData } = useApp();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipedMsg, setWipedMsg] = useState(false);

  const handleWipe = async () => {
    await resetAllData();
    setConfirmWipe(false);
    setWipedMsg(true);
    window.setTimeout(() => setWipedMsg(false), 3000);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white">
          Settings & Privacy Controls
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Configure on-device AI inference, live camera overlay behavior, data export, and complete account/data deletion.
        </p>
      </div>

      {/* Vision & Overlay Settings */}
      <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
        <h2 className="text-base font-bold text-white">
          AI Computer Vision & Coaching
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-slate-300" htmlFor="set-delegate">
              MediaPipe Hardware Delegate
            </label>
            <select
              id="set-delegate"
              value={settings.preferredDelegate}
              onChange={(e) =>
                updateSettings({
                  preferredDelegate: e.target.value as "AUTO" | "GPU" | "CPU",
                })
              }
              className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
            >
              <option value="AUTO">Auto (GPU WebGL with CPU Fallback)</option>
              <option value="GPU">Prefer GPU (OffscreenCanvas WebGL2)</option>
              <option value="CPU">Force CPU WASM</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-300" htmlFor="set-model">
              Pose Landmarker Model Complexity
            </label>
            <select
              id="set-model"
              value={settings.modelComplexity}
              onChange={(e) =>
                updateSettings({
                  modelComplexity: e.target.value as "lite" | "full",
                })
              }
              className="mt-1 w-full rounded-xl border border-slate-700 bg-[#080B11] px-3 py-2 text-sm text-white"
            >
              <option value="full">Full (Local Offline Bundle — Best Keypoint Accuracy)</option>
              <option value="lite">Lite (Local Offline Bundle — Lowest Latency CPU)</option>
            </select>
          </div>
        </div>

        <div className="space-y-2.5 pt-2 text-xs">
          {(
            [
              {
                key: "enableOpenCvDiagnostics",
                label: "Enable OpenCV.js Exposure, Focus & Motion Diagnostics",
              },
              {
                key: "mirrorVideo",
                label: "Mirror Front Camera Preview & Skeletal Overlay",
              },
              {
                key: "showReferenceGhost",
                label: "Show Transparent Ideal Posture Reference Ghost",
              },
              {
                key: "showElbowAngles",
                label: "Render Live Elbow Flexion Arcs & Degree Labels",
              },
              {
                key: "audioCoaching",
                label: "Audio Verification & Form Warning Chimes",
              },
              {
                key: "voiceCoaching",
                label: "Spoken Real-Time Form Cues (Web Speech API)",
              },
            ] as const
          ).map((toggle) => (
            <label
              key={toggle.key}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-[#080B11] px-4 py-3"
            >
              <span className="text-slate-200">{toggle.label}</span>
              <input
                type="checkbox"
                checked={settings[toggle.key]}
                onChange={(e) =>
                  updateSettings({ [toggle.key]: e.target.checked })
                }
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Privacy & Data Ownership */}
      <section className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h2 className="text-base font-bold text-white">
            Privacy, Consent & Account Deletion
          </h2>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          Raw video frames stay strictly in volatile browser memory during your workout and are never saved or transmitted. Your workout telemetry and profile live locally in IndexedDB (<code className="text-cyan-300">apexform_db</code>).
        </p>

        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-[#080B11] px-4 py-3 text-xs">
          <span className="text-slate-200">
            Camera & MediaPipe SDK Telemetry Consent Granted
          </span>
          <input
            type="checkbox"
            checked={settings.cameraConsentGranted}
            onChange={(e) =>
              updateSettings({
                cameraConsentGranted: e.target.checked,
                mediaPipeTelemetryConsent: e.target.checked,
              })
            }
            className="h-4 w-4 accent-emerald-500"
          />
        </label>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={exportAllData}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-4 w-4 text-cyan-400" />
            Export Workout Data (JSON)
          </button>

          {!confirmWipe ? (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-950/60"
            >
              <Trash2 className="h-4 w-4" />
              Delete Account & Wipe Local Data
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500 bg-rose-950/60 px-3 py-2 text-xs">
              <span className="text-rose-200">Confirm permanent erase?</span>
              <button
                type="button"
                onClick={() => void handleWipe()}
                className="rounded-lg bg-rose-500 px-3 py-1 font-bold text-white"
              >
                Yes, Delete All
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="rounded-lg border border-slate-700 px-3 py-1 text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {wipedMsg ? (
          <p className="text-xs font-semibold text-emerald-400">
            All local IndexedDB sessions, reminders, and profile records have been permanently deleted.
          </p>
        ) : null}
      </section>
    </div>
  );
}
