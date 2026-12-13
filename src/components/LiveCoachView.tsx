"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Eye,
  Flag,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { ExerciseGuideModal } from "./ExerciseGuideModal";
import { GuidedWorkoutBar } from "./GuidedWorkoutBar";
import {
  CATEGORY_BY_SLUG,
  getCategorySpec,
  PushUpCategorySlug,
} from "@/lib/pushup/categories";
import {
  calculateRepXp,
  RepRecordDTO,
  WorkoutSessionDTO,
} from "@/lib/pushup/gamification";
import { getTrainingPlanById } from "@/lib/training/plans";
import {
  computeSlotPrescription,
  resolveActiveWeek,
} from "@/lib/training/progressionEngine";
import { PlanExerciseSlot } from "@/lib/training/types";
import {
  PushUpRepStateMachine,
  RepEngineSnapshot,
} from "@/lib/pushup/repStateMachine";
import {
  CameraControllerCallbacks,
  CameraErrorCode,
  CameraTrackingController,
  listVideoDevices,
  VideoDeviceOption,
} from "@/lib/vision/cameraController";
import { renderPoseOverlay } from "@/lib/vision/overlayRenderer";
import {
  generateSyntheticPoseFrame,
  SimulationPreset,
} from "@/lib/vision/poseSimulator";
import { PoseTrackContinuityManager } from "@/lib/vision/trackingEngine";
import {
  DEFAULT_TRACKING_CONFIG,
  DelegateMode,
  TrackingFramePacket,
} from "@/lib/vision/types";

const SIM_PRESET_OPTIONS: Array<{ id: SimulationPreset; label: string }> = [
  { id: "standard_clean", label: "Standard (Clean)" },
  { id: "wide_clean", label: "Wide (Clean)" },
  { id: "close_clean", label: "Close-Grip (Clean)" },
  { id: "diamond_clean", label: "Diamond (Clean)" },
  { id: "incline_clean", label: "Incline (Clean)" },
  { id: "decline_clean", label: "Decline (Clean)" },
  { id: "knee_clean", label: "Knee (Clean)" },
  { id: "archer_clean", label: "Archer (Clean)" },
  { id: "pike_clean", label: "Pike (Clean)" },
  { id: "explosive_clean", label: "Explosive (Clean)" },
  { id: "fault_hip_sag", label: "Fault: Hip Sag" },
  { id: "fault_shallow", label: "Fault: Shallow Depth" },
  { id: "fault_no_lockout", label: "Fault: Incomplete Lockout" },
  { id: "fault_occlusion", label: "Fault: Occlusion / Low Confidence" },
];

export function LiveCoachView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetRepsParam = Number(searchParams.get("targetReps") ?? 0);
  const planIdParam = searchParams.get("planId");
  const dayIdParam = searchParams.get("dayId");
  const {
    settings,
    sessions,
    trainingState,
    clientNow,
    updateSettings,
    addWorkoutSession,
  } = useApp();

  const guidedPlan = useMemo(
    () => getTrainingPlanById(planIdParam, trainingState.customPlans),
    [planIdParam, trainingState.customPlans]
  );
  const guidedDay = useMemo(
    () =>
      guidedPlan && dayIdParam
        ? guidedPlan.days.find((d) => d.id === dayIdParam && !d.isRestDay) ?? null
        : null,
    [dayIdParam, guidedPlan]
  );
  const guidedWeek = useMemo(
    () =>
      guidedPlan && clientNow
        ? resolveActiveWeek(guidedPlan, trainingState, clientNow)
        : guidedPlan
        ? {
            weekNumber: 1,
            totalWeeks: guidedPlan.weeks.length,
            weekConfig: guidedPlan.weeks[0],
            isDeload: guidedPlan.weeks[0].isDeload,
          }
        : null,
    [clientNow, guidedPlan, trainingState]
  );
  const guidedPrescriptions = useMemo(() => {
    if (!guidedDay || !guidedWeek) return [];
    return guidedDay.exercises.map((slot) =>
      computeSlotPrescription(slot, guidedWeek.weekConfig, sessions)
    );
  }, [guidedDay, guidedWeek, sessions]);

  const [activeExIdx, setActiveExIdx] = useState(0);
  const [activeSetIdx, setActiveSetIdx] = useState(0);
  const [completedSetsMap, setCompletedSetsMap] = useState<
    Record<string, boolean[]>
  >({});
  const [setStartVerifiedBaseline, setSetStartVerifiedBaseline] = useState(0);
  const [guideExercise, setGuideExercise] = useState<{
    slug: PushUpCategorySlug;
    title?: string;
    tempo?: string;
    reps?: number;
    restSec?: number;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<CameraTrackingController | null>(null);
  const repEngineRef = useRef<PushUpRepStateMachine>(new PushUpRepStateMachine());
  const simManagerRef = useRef<PoseTrackContinuityManager>(
    new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG)
  );
  const recordedRepsRef = useRef<RepRecordDTO[]>([]);
  const lastRepIdRef = useRef<string | null>(null);
  const lastAudioCueAtRef = useRef<number>(0);
  const lastHudSyncAtRef = useRef<number>(0);
  const sessionStartedAtRef = useRef<string>("");

  useEffect(() => {
    if (!sessionStartedAtRef.current) {
      sessionStartedAtRef.current = new Date().toISOString();
    }
  }, []);

  const [mode, setMode] = useState<"camera" | "simulator">("camera");
  const [simPreset, setSimPreset] = useState<SimulationPreset>("standard_clean");
  const [simPlaying, setSimPlaying] = useState(true);
  const [devices, setDevices] = useState<VideoDeviceOption[]>([]);
  const [enginePhase, setEnginePhase] = useState<
    "idle" | "requesting_camera" | "loading_models" | "active" | "paused" | "error"
  >("idle");
  const [statusDetail, setStatusDetail] = useState("Ready to initialize camera");
  const [errorCode, setErrorCode] = useState<CameraErrorCode | undefined>(undefined);
  const [delegateMode, setDelegateMode] = useState<DelegateMode>("CPU");
  const [openCvActive, setOpenCvActive] = useState(false);

  const [hudPacket, setHudPacket] = useState<TrackingFramePacket | null>(null);
  const [hudSnapshot, setHudSnapshot] = useState<RepEngineSnapshot | null>(null);
  const [repLog, setRepLog] = useState<RepRecordDTO[]>([]);
  const [savingSession, setSavingSession] = useState(false);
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

  const speakOrChime = useCallback(
    (text: string, isPositive: boolean) => {
      const now = performance.now();
      if (!isPositive && now - lastAudioCueAtRef.current < 2400) return;
      lastAudioCueAtRef.current = now;

      if (settings.audioCoaching && typeof window !== "undefined") {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.value = isPositive ? 880 : 310;
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.15);
            window.setTimeout(() => void ctx.close(), 250);
          }
        } catch {
          // Audio blocked by browser policy
        }
      }

      if (
        settings.voiceCoaching &&
        typeof window !== "undefined" &&
        "speechSynthesis" in window
      ) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.rate = 1.05;
          window.speechSynthesis.speak(utter);
        } catch {
          // Speech unavailable
        }
      }
    },
    [settings.audioCoaching, settings.voiceCoaching]
  );

  const handlePacket = useCallback(
    (packet: TrackingFramePacket) => {
      const snapshot = repEngineRef.current.processFrame(packet);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const spec = getCategorySpec(snapshot.activeCategory);
          renderPoseOverlay(ctx, canvas.width, canvas.height, packet, {
            mirror: mode === "camera" ? settings.mirrorVideo : false,
            showReferenceGhost: settings.showReferenceGhost,
            showAngles: settings.showElbowAngles,
            targetBottomAngleDeg: spec.rules.bottomMaxElbowAngleDeg,
            repPhase: snapshot.phase,
            jointHealth: snapshot.formEvaluation.jointHealth,
            formQualityScore: snapshot.formEvaluation.qualityScore,
          });
        }
      }

      let repTransitioned = false;
      if (
        snapshot.lastRepEvent &&
        snapshot.lastRepEvent.id !== lastRepIdRef.current
      ) {
        repTransitioned = true;
        const evt = snapshot.lastRepEvent;
        lastRepIdRef.current = evt.id;

        const dto: RepRecordDTO = {
          id: evt.id,
          repNumber: evt.repIndex,
          category: evt.category,
          isValid: evt.isValid,
          rejectionReason: evt.rejectionReason,
          correctiveTip: evt.correctiveTip,
          formQualityScore: evt.formQualityScore,
          minElbowAngleDeg: evt.minElbowAngleDeg,
          avgPlankAngleDeg: evt.avgPlankAngleDeg,
          classificationConfidence: evt.classificationConfidence,
          durationMs: evt.durationMs,
        };
        recordedRepsRef.current = [dto, ...recordedRepsRef.current];
        setRepLog(recordedRepsRef.current);

        if (evt.isValid) {
          speakOrChime(`Rep ${snapshot.verifiedCount}`, true);
        } else if (evt.correctiveTip) {
          speakOrChime(evt.correctiveTip, false);
        }
      } else if (
        snapshot.formEvaluation.hasRejectionFault &&
        snapshot.formEvaluation.primaryCue &&
        snapshot.phase === "BOTTOM_POSITION"
      ) {
        speakOrChime(snapshot.formEvaluation.primaryCue, false);
      }

      const now = performance.now();
      if (repTransitioned || now - lastHudSyncAtRef.current >= 80) {
        lastHudSyncAtRef.current = now;
        setHudPacket(packet);
        setHudSnapshot(snapshot);
      }
    },
    [
      mode,
      settings.mirrorVideo,
      settings.showElbowAngles,
      settings.showReferenceGhost,
      speakOrChime,
    ]
  );

  // Live Camera + Web Worker Lifecycle (strictly cleaned up on unmount / Next <Activity>)
  useEffect(() => {
    if (mode !== "camera" || !settings.cameraConsentGranted) {
      controllerRef.current?.dispose();
      controllerRef.current = null;
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    const callbacks: CameraControllerCallbacks = {
      onStatusChange: (st) => {
        setEnginePhase(st.phase);
        setStatusDetail(st.detail);
        setErrorCode(st.errorCode);
        if (st.delegate) setDelegateMode(st.delegate);
        if (typeof st.openCvActive === "boolean") setOpenCvActive(st.openCvActive);
      },
      onPacket: handlePacket,
    };

    const controller = new CameraTrackingController(callbacks, {
      preferredDelegate: settings.preferredDelegate,
      modelComplexity: settings.modelComplexity,
      enableOpenCvDiagnostics: settings.enableOpenCvDiagnostics,
      enableLowLightEnhancement: true,
      mirrorVideo: settings.mirrorVideo,
    });
    controllerRef.current = controller;

    void controller
      .start(videoEl, settings.selectedCameraId || undefined)
      .then(() => listVideoDevices().then(setDevices));

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [
    mode,
    settings.cameraConsentGranted,
    settings.enableOpenCvDiagnostics,
    settings.mirrorVideo,
    settings.modelComplexity,
    settings.preferredDelegate,
    settings.selectedCameraId,
    handlePacket,
  ]);

  // Deterministic AI Simulator Loop (executes the unified tracking & rep pipeline)
  useEffect(() => {
    if (mode !== "simulator") return;

    let rafId = 0;
    const simStart = performance.now();
    let frameSeq = 0;
    let lastStep = simStart;

    const loop = (now: number) => {
      if (simPlaying && now - lastStep >= 33) {
        lastStep = now;
        const elapsed = now - simStart;
        const cycleDurationMs = simPreset === "explosive_clean" ? 1350 : 2100;
        const cycleProgress = (elapsed % cycleDurationMs) / cycleDurationMs;
        const rawPose = generateSyntheticPoseFrame(simPreset, cycleProgress, elapsed);

        const packet = simManagerRef.current.processDetection({
          frameId: ++frameSeq,
          timestampMs: now,
          poses2D: [rawPose],
          posesWorld: [rawPose],
          environment: {
            meanLuminance: 136,
            contrastStdDev: 48,
            blurVariance: 165,
            cameraMotionScore: 1.2,
            lightingStatus: "good",
            sharpnessStatus: "sharp",
            openCvActive: true,
          },
          fps: 30,
          inferenceLatencyMs: 9.4,
          openCvLatencyMs: 2.1,
          delegate: "SIMULATOR",
          processingWidth: 640,
          processingHeight: 360,
        });

        handlePacket(packet);
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [mode, simPreset, simPlaying, handlePacket]);

  const handleResetSet = () => {
    repEngineRef.current.reset();
    simManagerRef.current.reset();
    controllerRef.current?.resetTracking();
    recordedRepsRef.current = [];
    lastRepIdRef.current = null;
    setRepLog([]);
    setHudSnapshot(null);
  };

  const handleFinishSession = async () => {
    setSavingSession(true);
    const reps = [...recordedRepsRef.current].reverse();
    const verifiedList = reps.filter((r) => r.isValid);
    const rejectedCount = reps.length - verifiedList.length;

    const categoryBreakdown: Partial<Record<PushUpCategorySlug, number>> = {};
    let xpEarned = 0;
    verifiedList.forEach((rep, idx) => {
      categoryBreakdown[rep.category] = (categoryBreakdown[rep.category] ?? 0) + 1;
      xpEarned += calculateRepXp(rep.category, rep.formQualityScore, idx);
    });

    const primaryCategory =
      (Object.entries(categoryBreakdown).sort((a, b) => b[1] - a[1])[0]?.[0] as
        | PushUpCategorySlug
        | undefined) ??
      hudSnapshot?.activeCategory ??
      "standard";

    const avgFormQuality =
      verifiedList.length > 0
        ? Math.round(
            verifiedList.reduce((sum, r) => sum + r.formQualityScore, 0) /
              verifiedList.length
          )
        : 0;

    const sessionId = `session-${Date.now()}`;
    const completedSlotIds =
      guidedDay?.exercises
        .filter((slot) => {
          const flags = completedSetsMap[slot.id];
          return Boolean(flags && flags.some(Boolean));
        })
        .map((slot) => slot.id) ?? [];

    const session: WorkoutSessionDTO = {
      id: sessionId,
      startedAt: sessionStartedAtRef.current || new Date().toISOString(),
      endedAt: new Date().toISOString(),
      verifiedReps: verifiedList.length,
      rejectedReps: rejectedCount,
      avgFormQuality,
      xpEarned,
      primaryCategory,
      categoryBreakdown,
      reps,
      source: mode,
      ...(guidedPlan && guidedDay && guidedWeek
        ? {
            planContext: {
              planId: guidedPlan.id,
              planName: guidedPlan.name,
              dayId: guidedDay.id,
              dayTitle: guidedDay.title,
              weekNumber: guidedWeek.weekNumber,
              isDeload: guidedWeek.isDeload,
              completedSlotIds,
            },
          }
        : {}),
    };

    await addWorkoutSession(session);
    controllerRef.current?.dispose();
    router.push(`/summary/${sessionId}`);
  };

  const activeSpec = hudSnapshot
    ? CATEGORY_BY_SLUG[hudSnapshot.activeCategory]
    : CATEGORY_BY_SLUG.standard;

  const effectiveDelegate: DelegateMode =
    mode === "simulator" ? "SIMULATOR" : delegateMode;
  const effectiveOpenCv = mode === "simulator" ? true : openCvActive;
  const effectivePhase = mode === "simulator" ? "active" : enginePhase;
  const effectiveStatus =
    mode === "simulator" ? `AI Simulator running: ${simPreset}` : statusDetail;

  const verifiedReps = hudSnapshot?.verifiedCount ?? 0;
  const rejectedReps = hudSnapshot?.rejectedCount ?? 0;
  const qualityScore = hudSnapshot?.formEvaluation.qualityScore ?? 100;
  const cueText = hudSnapshot?.statusBanner ?? effectiveStatus;
  const repsInCurrentSet = Math.max(0, verifiedReps - setStartVerifiedBaseline);

  const handleCompleteGuidedSet = () => {
    if (!guidedDay) return;
    const slot = guidedDay.exercises[activeExIdx];
    const rx = guidedPrescriptions[activeExIdx];
    if (!slot || !rx) return;

    const currentFlags =
      completedSetsMap[slot.id] ??
      Array.from({ length: rx.targetSets }, () => false);
    const nextFlags = currentFlags.map((v, i) => (i === activeSetIdx ? true : v));
    setCompletedSetsMap((prev) => ({ ...prev, [slot.id]: nextFlags }));
    setSetStartVerifiedBaseline(verifiedReps);

    if (activeSetIdx < rx.targetSets - 1) {
      setActiveSetIdx((i) => i + 1);
    } else if (activeExIdx < guidedDay.exercises.length - 1) {
      const nextSlot = guidedDay.exercises[activeExIdx + 1];
      setActiveExIdx((i) => i + 1);
      setActiveSetIdx(0);
      if (mode === "simulator" && nextSlot) {
        setSimPreset(getCategorySpec(nextSlot.category).simulationPreset);
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#05070B] text-slate-100">
      {/* Compact Distraction-Free Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#080B11]/95 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
          <div>
            <h1 className="text-sm font-bold text-white">
              Live AI Push-Up Coach
            </h1>
            <p className="text-[11px] text-slate-400">
              {effectiveDelegate} ·{" "}
              {effectiveOpenCv ? "OpenCV Active" : "MediaPipe Active"} ·{" "}
              {hudPacket
                ? `${hudPacket.telemetry.fps} FPS (${hudPacket.telemetry.inferenceLatencyMs} ms)`
                : effectiveStatus}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0D1219] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                handleResetSet();
                setMode("camera");
              }}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                mode === "camera"
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Live Camera
            </button>
            <button
              type="button"
              onClick={() => {
                handleResetSet();
                setMode("simulator");
              }}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                mode === "simulator"
                  ? "bg-cyan-400 text-slate-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              AI Pose Simulator
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              updateSettings({ showReferenceGhost: !settings.showReferenceGhost })
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              settings.showReferenceGhost
                ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                : "border-slate-800 bg-slate-900 text-slate-400"
            }`}
          >
            <Eye className="h-3.5 w-3.5" /> Ghost
          </button>

          <button
            type="button"
            onClick={() =>
              updateSettings({ audioCoaching: !settings.audioCoaching })
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              settings.audioCoaching
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-slate-800 bg-slate-900 text-slate-400"
            }`}
            aria-label="Toggle audio feedback"
          >
            {settings.audioCoaching ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            Audio
          </button>

          <button
            type="button"
            onClick={handleResetSet}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reset
          </button>

          <button
            type="button"
            disabled={savingSession}
            onClick={() => void handleFinishSession()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            <Flag className="h-3.5 w-3.5" />
            {savingSession ? "Saving..." : "Finish Workout"}
          </button>
        </div>
      </header>

      {guidedPlan && guidedDay && guidedWeek ? (
        <GuidedWorkoutBar
          plan={guidedPlan}
          day={guidedDay}
          weekNumber={guidedWeek.weekNumber}
          isDeload={guidedWeek.isDeload}
          prescriptions={guidedPrescriptions}
          activeExIdx={activeExIdx}
          activeSetIdx={activeSetIdx}
          completedSetsMap={completedSetsMap}
          repsInCurrentSet={repsInCurrentSet}
          mode={mode}
          onSelectExercise={(idx) => {
            setActiveExIdx(idx);
            setActiveSetIdx(0);
            setSetStartVerifiedBaseline(verifiedReps);
          }}
          onSelectSet={(setIdx) => setActiveSetIdx(setIdx)}
          onCompleteCurrentSet={handleCompleteGuidedSet}
          onOpenGuide={(slot: PlanExerciseSlot, rx) =>
            setGuideExercise({
              slug: slot.category,
              title: slot.title,
              tempo: rx.tempo,
              reps: rx.targetReps,
              restSec: rx.targetRestSec,
            })
          }
          onSyncSimulator={(preset) => {
            handleResetSet();
            setSetStartVerifiedBaseline(0);
            setSimPreset(preset);
          }}
          onPlayRestEndChime={() => speakOrChime("Rest complete, begin next set", true)}
        />
      ) : null}

      {/* Main Viewport Layout */}
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 gap-4 p-4 lg:grid-cols-[1fr_340px]">
        <section className="relative flex min-h-[460px] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#080C12] shadow-2xl">
          {mode === "camera" && !settings.cameraConsentGranted ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                <ShieldCheck className="h-8 w-8" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-white">
                On-Device AI Camera Permission & Privacy Pledge
              </h2>
              <p className="mt-2 max-w-lg text-sm text-slate-300">
                Your camera feed is analyzed strictly in browser memory inside a dedicated Web Worker using MediaPipe Pose Landmarker & OpenCV.js. Video frames are never recorded, stored, or uploaded.
              </p>
              <p className="mt-2 max-w-lg text-xs text-slate-400">
                Note: Per MediaPipe Tasks SDK terms, non-video API utilization/performance metrics may be collected by the MediaPipe runtime library.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      cameraConsentGranted: true,
                      mediaPipeTelemetryConsent: true,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Camera className="h-4 w-4" />
                  Allow Camera & Start AI Coach
                </button>
                <button
                  type="button"
                  onClick={() => setMode("simulator")}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-semibold text-cyan-300 hover:bg-slate-800"
                >
                  <Sparkles className="h-4 w-4" />
                  Launch AI Pose Simulator (No Camera)
                </button>
              </div>
            </div>
          ) : (
            <div className="relative flex flex-1 flex-col justify-center overflow-hidden bg-[#070B11]">
              {/* Top HUD: docked header bar on portrait mobile (<sm), floating corner overlays on sm+ */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 bg-[#05070B]/95 px-3 py-2 sm:pointer-events-none sm:absolute sm:inset-x-4 sm:top-4 sm:items-start sm:gap-3 sm:border-0 sm:bg-transparent sm:p-0">
                <div className="flex flex-wrap items-center gap-2 sm:items-start sm:gap-3">
                  <div className="rounded-xl border border-slate-700/80 bg-[#05070B]/85 px-3 py-1.5 backdrop-blur-md sm:rounded-2xl sm:px-5 sm:py-3">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 sm:text-[11px]">
                      Verified Reps
                      {targetRepsParam > 0 ? ` / ${targetRepsParam}` : ""}
                    </p>
                    <div className="flex items-baseline gap-2 sm:gap-3">
                      <span
                        data-testid="live-rep-count"
                        className="text-3xl font-black tracking-tight text-emerald-400 tabular-nums sm:text-5xl md:text-6xl"
                      >
                        {verifiedReps}
                      </span>
                      {rejectedReps > 0 ? (
                        <span
                          data-testid="live-rejected-count"
                          className="rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[11px] font-bold text-rose-300 tabular-nums sm:px-2 sm:text-xs"
                        >
                          {rejectedReps} invalid
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-700/80 bg-[#05070B]/85 px-3 py-1.5 backdrop-blur-md sm:rounded-2xl sm:px-4 sm:py-3">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 sm:text-[11px]">
                      Auto-Detected Variation
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5 sm:mt-1 sm:gap-2">
                      {hudSnapshot?.isUncertain ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-300 sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-sm">
                          <AlertTriangle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                          Uncertain Variation
                        </span>
                      ) : (
                        <span
                          data-testid="live-category-name"
                          className="text-sm font-bold text-white sm:text-lg"
                        >
                          {activeSpec.name}
                        </span>
                      )}
                      <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-cyan-300 tabular-nums sm:px-2 sm:text-xs">
                        {Math.round((hudSnapshot?.classification.confidence ?? 0) * 100)}%
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-400 sm:mt-1 sm:text-[11px]">
                      Phase:{" "}
                      <span className="font-mono font-semibold text-slate-200">
                        {hudSnapshot?.phase ?? "STANDBY"}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Form Quality & Environment Badge */}
                <div className="flex flex-col items-end gap-2">
                  <div className="w-28 rounded-xl border border-slate-700/80 bg-[#05070B]/85 p-2 backdrop-blur-md sm:w-48 sm:rounded-2xl sm:p-3">
                    <div className="flex items-center justify-between text-[11px] sm:text-xs">
                      <span className="font-semibold text-slate-300">
                        <span className="sm:hidden">Form</span>
                        <span className="hidden sm:inline">Form Quality</span>
                      </span>
                      <span
                        className={`font-bold tabular-nums ${
                          qualityScore >= 85
                            ? "text-emerald-400"
                            : qualityScore >= 65
                            ? "text-amber-400"
                            : "text-rose-400"
                        }`}
                      >
                        {qualityScore}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800 sm:mt-1.5 sm:h-2">
                      <div
                        className={`h-full transition-all duration-150 ${
                          qualityScore >= 85
                            ? "bg-emerald-500"
                            : qualityScore >= 65
                            ? "bg-amber-500"
                            : "bg-rose-500"
                        }`}
                        style={{ width: `${qualityScore}%` }}
                      />
                    </div>
                  </div>

                  {hudPacket?.environment.openCvActive ? (
                    <div className="hidden rounded-xl border border-slate-700/70 bg-[#05070B]/80 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md sm:block">
                      Light:{" "}
                      <strong
                        className={
                          hudPacket.environment.lightingStatus === "good"
                            ? "text-emerald-400"
                            : "text-amber-400"
                        }
                      >
                        {hudPacket.environment.lightingStatus.replace("_", " ")}
                      </strong>
                      {hudPacket.environment.lowLightEnhanced ? (
                        <span className="ml-1 text-cyan-300">(Boosted)</span>
                      ) : null}{" "}
                      · Focus:{" "}
                      <strong
                        className={
                          hudPacket.environment.sharpnessStatus === "sharp"
                            ? "text-emerald-400"
                            : "text-amber-400"
                        }
                      >
                        {hudPacket.environment.sharpnessStatus}
                      </strong>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Camera / Simulator Render Stage */}
              <div className="relative flex min-h-[300px] w-full flex-1 items-center justify-center overflow-hidden bg-[#070B11] sm:min-h-[420px]">
                <div
                  className="relative w-full max-h-[70vh] sm:max-h-[75vh]"
                  style={{
                    aspectRatio:
                      mode === "camera"
                        ? `${videoDims.width} / ${videoDims.height}`
                        : "16 / 9",
                  }}
                >
                  {mode === "camera" ? (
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
                  ) : (
                    <div
                      className="absolute inset-0"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, rgba(51,65,85,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(51,65,85,0.22) 1px, transparent 1px), radial-gradient(circle at top, #102030 0%, #06090E 75%)",
                        backgroundSize: "48px 48px, 48px 48px, 100% 100%",
                      }}
                    >
                      <div className="absolute inset-x-0 top-[73%] h-0.5 bg-emerald-500/30" />
                    </div>
                  )}

                  <canvas
                    ref={canvasRef}
                    width={mode === "camera" ? videoDims.width : 960}
                    height={mode === "camera" ? videoDims.height : 540}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  />
                </div>

                {/* Camera Error Recovery Overlay */}
                {mode === "camera" && effectivePhase === "error" ? (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#05070B]/95 p-6 text-center">
                    <AlertTriangle className="h-10 w-10 text-amber-400" />
                    <h3 className="mt-3 text-lg font-bold text-white">
                      {errorCode === "permission_denied"
                        ? "Camera Permission Needed"
                        : "Camera Unavailable"}
                    </h3>
                    <p className="mt-1 max-w-md text-sm text-slate-300">
                      {statusDetail}
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => updateSettings({ cameraConsentGranted: true })}
                        className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        Retry Camera
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode("simulator")}
                        className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300"
                      >
                        Switch to AI Pose Simulator
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Bottom Real-Time Coaching Cue & Framing Guidance Banner: docked below camera on mobile (<sm), floating overlay on sm+ */}
              <div className="relative z-10 flex flex-col items-center gap-1.5 border-t border-slate-800/70 bg-[#05070B]/95 px-3 py-2.5 sm:pointer-events-none sm:absolute sm:inset-x-4 sm:bottom-4 sm:gap-2 sm:border-0 sm:bg-transparent sm:p-0">
                {hudPacket?.framingGuidance &&
                hudPacket.framingStatus !== "optimal" ? (
                  <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/90 px-3 py-1 text-center text-[11px] font-medium text-cyan-200 backdrop-blur-md sm:px-4 sm:py-1.5 sm:text-xs">
                    {hudPacket.framingGuidance}
                  </div>
                ) : null}

                {hudSnapshot?.fatigueWarning ? (
                  <div className="rounded-xl border border-amber-500/50 bg-amber-950/90 px-3 py-1.5 text-center text-[11px] font-medium text-amber-200 backdrop-blur-md sm:px-4 sm:py-2 sm:text-xs">
                    {hudSnapshot.fatigueWarning}
                  </div>
                ) : null}

                <div
                  role="status"
                  aria-live="polite"
                  className={`max-w-full rounded-xl border px-4 py-2 text-center text-xs font-semibold shadow-xl backdrop-blur-md sm:rounded-2xl sm:px-5 sm:py-2.5 sm:text-sm ${
                    hudSnapshot?.isUncertain
                      ? "border-amber-500/50 bg-amber-950/90 text-amber-200"
                      : hudSnapshot?.formEvaluation.hasRejectionFault ||
                        cueText.startsWith("Rep not counted")
                      ? "border-rose-500/50 bg-rose-950/90 text-rose-200"
                      : cueText.startsWith("Rep ")
                      ? "border-emerald-500/50 bg-emerald-950/90 text-emerald-200"
                      : "border-slate-700/80 bg-[#05070B]/90 text-slate-100"
                  }`}
                >
                  {cueText}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-[#080B11] px-4 py-3 text-xs">
            {mode === "simulator" ? (
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-slate-400" htmlFor="sim-preset">
                  Scenario:
                </label>
                <select
                  id="sim-preset"
                  value={simPreset}
                  onChange={(e) => {
                    handleResetSet();
                    setSimPreset(e.target.value as SimulationPreset);
                  }}
                  className="rounded-lg border border-slate-700 bg-[#0D1219] px-2.5 py-1.5 text-xs text-white"
                >
                  {SIM_PRESET_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSimPlaying((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200 hover:bg-slate-800"
                >
                  {simPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause Sim
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" /> Resume Sim
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {devices.length > 0 ? (
                  <select
                    aria-label="Select camera device"
                    value={settings.selectedCameraId}
                    onChange={(e) =>
                      updateSettings({ selectedCameraId: e.target.value })
                    }
                    className="rounded-lg border border-slate-700 bg-[#0D1219] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="">Default Camera</option>
                    {devices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                ) : null}
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ mirrorVideo: !settings.mirrorVideo })
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200"
                >
                  Mirror: {settings.mirrorVideo ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (enginePhase === "paused") {
                      controllerRef.current?.resume();
                    } else {
                      controllerRef.current?.pause();
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200"
                >
                  {enginePhase === "paused" ? (
                    <>
                      <Play className="h-3.5 w-3.5" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex items-center gap-3 text-slate-400">
              <span>
                Elbow:{" "}
                <strong className="font-mono text-white">
                  {hudSnapshot?.currentElbowAngleDeg !== null &&
                  hudSnapshot?.currentElbowAngleDeg !== undefined
                    ? `${Math.round(hudSnapshot.currentElbowAngleDeg)}°`
                    : "--"}
                </strong>
              </span>
              <span>
                Plank:{" "}
                <strong className="font-mono text-white">
                  {hudPacket?.metrics.bodyAlignmentAngleDeg !== null &&
                  hudPacket?.metrics.bodyAlignmentAngleDeg !== undefined
                    ? `${Math.round(hudPacket.metrics.bodyAlignmentAngleDeg)}°`
                    : "--"}
                </strong>
              </span>
              <span>
                View:{" "}
                <strong className="text-cyan-300">
                  {hudPacket?.metrics.estimatedCameraView ?? "unknown"}
                </strong>
              </span>
            </div>
          </div>
        </section>

        {/* Right Telemetry & Rep Log Rail */}
        <aside className="flex flex-col gap-4">
          <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                Live Biomechanics
              </h2>
              <Activity className="h-4 w-4 text-emerald-400" />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-slate-800 bg-[#080B11] p-2.5">
                <dt className="text-slate-400">Confidence</dt>
                <dd className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                  {Math.round((hudPacket?.confidenceScore ?? 0) * 100)}%
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#080B11] p-2.5">
                <dt className="text-slate-400">XP Multiplier</dt>
                <dd className="mt-0.5 font-mono text-base font-bold text-emerald-400 tabular-nums">
                  {activeSpec.xpMultiplier}x
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#080B11] p-2.5">
                <dt className="text-slate-400">Hand Span Ratio</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                  {hudPacket?.metrics.handToShoulderWidthRatio?.toFixed(2) ?? "--"}x
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#080B11] p-2.5">
                <dt className="text-slate-400">Shoulder Flare</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                  {hudPacket?.metrics.shoulderFlareDeg
                    ? `${Math.round(hudPacket.metrics.shoulderFlareDeg)}°`
                    : "--"}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-slate-500">
              Angles are monocular pose-estimated fitness heuristics, not clinical measurements.
            </p>
          </div>

          <div className="flex flex-1 flex-col rounded-2xl border border-slate-800 bg-[#0D1219] p-4">
            <h2 className="text-sm font-bold text-white">Rep Validation Feed</h2>
            <div className="mt-3 max-h-[360px] flex-1 space-y-2 overflow-y-auto">
              {repLog.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                  Perform push-ups in view (or enable Simulator Mode) to see verified & rejected repetitions in real time.
                </p>
              ) : (
                repLog.map((rep) => (
                  <div
                    key={rep.id}
                    className={`rounded-xl border p-3 text-xs ${
                      rep.isValid
                        ? "border-emerald-500/30 bg-emerald-950/20"
                        : "border-rose-500/30 bg-rose-950/25"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                        {rep.isValid ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-rose-400" />
                        )}
                        Rep #{rep.repNumber} ·{" "}
                        {CATEGORY_BY_SLUG[rep.category]?.shortName}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-200">
                        {rep.formQualityScore}%
                      </span>
                    </div>
                    {rep.isValid ? (
                      <p className="mt-1 text-[11px] text-emerald-300/90 tabular-nums">
                        Depth {rep.minElbowAngleDeg}° · {rep.durationMs} ms
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-rose-300">
                        Rejected: {rep.correctiveTip ?? rep.rejectionReason}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {guideExercise ? (
        <ExerciseGuideModal
          slug={guideExercise.slug}
          titleOverride={guideExercise.title}
          tempo={guideExercise.tempo}
          targetReps={guideExercise.reps}
          restSec={guideExercise.restSec}
          onClose={() => setGuideExercise(null)}
        />
      ) : null}
    </div>
  );
}
