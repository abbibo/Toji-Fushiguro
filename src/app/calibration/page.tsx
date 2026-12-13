"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import {
  CameraTrackingController,
  listVideoDevices,
  VideoDeviceOption,
} from "@/lib/vision/cameraController";
import { renderPoseOverlay } from "@/lib/vision/overlayRenderer";
import { POSE_LANDMARK, TrackingFramePacket } from "@/lib/vision/types";

export default function CalibrationPage() {
  const { settings, updateSettings } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<CameraTrackingController | null>(null);

  const [devices, setDevices] = useState<VideoDeviceOption[]>([]);
  const [statusDetail, setStatusDetail] = useState("Grant camera access to calibrate room lighting & body framing.");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [packet, setPacket] = useState<TrackingFramePacket | null>(null);
  const [videoDims, setVideoDims] = useState<{ width: number; height: number }>({
    width: 960,
    height: 540,
  });

  const syncVideoDimensions = useCallback(() => {
    const v = videoRef.current;
    if (!v || v.videoWidth <= 0 || v.videoHeight <= 0) return;
    setVideoDims((prev) =>
      prev.width === v.videoWidth && prev.height === v.videoHeight
        ? prev
        : { width: v.videoWidth, height: v.videoHeight }
    );
  }, []);

  const handlePacket = useCallback(
    (pkt: TrackingFramePacket) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          renderPoseOverlay(ctx, canvas.width, canvas.height, pkt, {
            mirror: settings.mirrorVideo,
            showReferenceGhost: false,
            showAngles: true,
            targetBottomAngleDeg: 95,
            repPhase: "STANDBY",
            jointHealth: {},
            formQualityScore: 100,
          });
        }
      }
      setPacket(pkt);
    },
    [settings.mirrorVideo]
  );

  useEffect(() => {
    if (!settings.cameraConsentGranted) {
      controllerRef.current?.dispose();
      controllerRef.current = null;
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    const controller = new CameraTrackingController(
      {
        onStatusChange: (st) => {
          setStatusDetail(st.detail);
          setErrorMsg(st.phase === "error" ? st.detail : null);
        },
        onPacket: handlePacket,
      },
      {
        preferredDelegate: settings.preferredDelegate,
        modelComplexity: settings.modelComplexity,
        enableOpenCvDiagnostics: true,
        enableLowLightEnhancement: true,
        mirrorVideo: settings.mirrorVideo,
      }
    );
    controllerRef.current = controller;

    void controller
      .start(videoEl, settings.selectedCameraId || undefined)
      .then(() => listVideoDevices().then(setDevices));

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [
    handlePacket,
    settings.cameraConsentGranted,
    settings.mirrorVideo,
    settings.modelComplexity,
    settings.preferredDelegate,
    settings.selectedCameraId,
  ]);

  const checkVisible = (idxA: number, idxB: number) => {
    const a = packet?.landmarks[idxA];
    const b = packet?.landmarks[idxB];
    return Boolean((a && a.visibility >= 0.38) || (b && b.visibility >= 0.38));
  };

  const upperReady =
    checkVisible(POSE_LANDMARK.LEFT_SHOULDER, POSE_LANDMARK.RIGHT_SHOULDER) &&
    checkVisible(POSE_LANDMARK.LEFT_ELBOW, POSE_LANDMARK.RIGHT_ELBOW) &&
    checkVisible(POSE_LANDMARK.LEFT_WRIST, POSE_LANDMARK.RIGHT_WRIST);
  const coreReady =
    checkVisible(POSE_LANDMARK.LEFT_HIP, POSE_LANDMARK.RIGHT_HIP) &&
    checkVisible(POSE_LANDMARK.LEFT_KNEE, POSE_LANDMARK.RIGHT_KNEE) &&
    checkVisible(POSE_LANDMARK.LEFT_ANKLE, POSE_LANDMARK.RIGHT_ANKLE);

  const env = packet?.environment;
  const lightingGood = !env || env.lightingStatus === "good";
  const sharpnessGood = !env || env.sharpnessStatus === "sharp";
  const viewOptimal = packet?.metrics.estimatedCameraView === "angled_45";
  const framingOptimal = packet?.framingStatus === "optimal";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            Camera Setup & Biomechanical Calibration
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Verify framing, ~45° perspective, OpenCV exposure/focus, and full-body landmark detection before your set.
          </p>
        </div>
        <Link
          href="/track"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
        >
          Proceed to Live Coach <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#080C12]">
          {!settings.cameraConsentGranted ? (
            <div className="flex aspect-video flex-col items-center justify-center p-8 text-center">
              <ShieldCheck className="h-10 w-10 text-emerald-400" />
              <h2 className="mt-3 text-lg font-bold text-white">
                Authorize Camera Access
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-300">
                Calibration runs MediaPipe Pose Landmarker and OpenCV.js strictly locally on your device.
              </p>
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    cameraConsentGranted: true,
                    mediaPipeTelemetryConsent: true,
                  })
                }
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Camera className="h-4 w-4" /> Enable Camera Preview
              </button>
            </div>
          ) : (
            <div className="relative flex w-full items-center justify-center bg-[#070B11]">
              <div
                className="relative w-full"
                style={{ aspectRatio: `${videoDims.width} / ${videoDims.height}` }}
              >
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  onLoadedMetadata={syncVideoDimensions}
                  onResize={syncVideoDimensions}
                  className={`h-full w-full object-contain ${
                    settings.mirrorVideo ? "-scale-x-100" : ""
                  }`}
                />
                <canvas
                  ref={canvasRef}
                  width={videoDims.width}
                  height={videoDims.height}
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                />
                {/* Framing guide rectangle */}
                <div className="pointer-events-none absolute inset-5 rounded-2xl border-2 border-dashed border-cyan-400/35" />
              </div>
              {errorMsg ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#05070B]/90 p-6 text-center">
                  <AlertTriangle className="h-8 w-8 text-amber-400" />
                  <p className="mt-2 text-sm text-slate-200">{errorMsg}</p>
                  <button
                    type="button"
                    onClick={() => updateSettings({ selectedCameraId: "" })}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Retry Default Camera
                  </button>
                </div>
              ) : null}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
            <span>{statusDetail}</span>
            {devices.length > 0 ? (
              <select
                aria-label="Camera selection"
                value={settings.selectedCameraId}
                onChange={(e) =>
                  updateSettings({ selectedCameraId: e.target.value })
                }
                className="rounded-lg border border-slate-700 bg-[#0D1219] px-2.5 py-1 text-xs text-white"
              >
                <option value="">Default Camera</option>
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-3">
            <h2 className="text-sm font-bold text-white">
              Landmark & Framing Checklist
            </h2>
            {[
              {
                label: "Upper Body (Shoulders, Elbows, Wrists)",
                ok: upperReady,
              },
              {
                label: "Lower Kinetic Chain (Hips, Knees, Ankles)",
                ok: coreReady,
              },
              {
                label: "45° Front-Side Angle (Best for all 10 categories)",
                ok: viewOptimal,
              },
              {
                label: "Full-Body Distance & Frame Clearance",
                ok: framingOptimal,
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#080B11] px-3.5 py-2.5 text-xs"
              >
                <span className="text-slate-200">{row.label}</span>
                {row.ok ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" /> Ready
                  </span>
                ) : (
                  <span className="text-slate-400">Adjust frame</span>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                OpenCV.js Room Diagnostics
              </h2>
              <Sun className="h-4 w-4 text-amber-400" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
                <p className="text-slate-400">Mean Luminance</p>
                <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">
                  {env ? Math.round(env.meanLuminance) : "--"}
                </p>
                <p className={`text-[11px] ${lightingGood ? "text-emerald-400" : "text-amber-400"}`}>
                  {env ? env.lightingStatus.replace("_", " ") : "waiting"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#080B11] p-3">
                <p className="text-slate-400">Laplacian Focus</p>
                <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">
                  {env ? Math.round(env.blurVariance) : "--"}
                </p>
                <p className={`text-[11px] ${sharpnessGood ? "text-emerald-400" : "text-amber-400"}`}>
                  {env ? env.sharpnessStatus : "waiting"}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Detected perspective:{" "}
              <strong className="text-cyan-300">
                {packet?.metrics.estimatedCameraView ?? "unknown"}
              </strong>
              .{" "}
              {packet?.framingGuidance
                ? packet.framingGuidance
                : "Avoid pure 90° side views if training Wide, Narrow, or Diamond variations."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
