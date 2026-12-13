/// <reference lib="webworker" />

import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  DEFAULT_ENV_DIAGNOSTICS,
  OpenCvDiagnosticsEngine,
} from "../lib/vision/openCvDiagnostics";
import { PoseTrackContinuityManager } from "../lib/vision/trackingEngine";
import {
  DEFAULT_TRACKING_CONFIG,
  DelegateMode,
  TrackingEngineConfig,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from "../lib/vision/types";

let config: TrackingEngineConfig = { ...DEFAULT_TRACKING_CONFIG };
let poseLandmarker: PoseLandmarker | null = null;
let activeDelegate: DelegateMode = "CPU";
const openCvEngine = new OpenCvDiagnosticsEngine();
let trackManager = new PoseTrackContinuityManager(config);

let diagCanvas: OffscreenCanvas | null = null;
let diagCtx: OffscreenCanvasRenderingContext2D | null = null;
let lastFrameTimestamp = 0;
let rollingFps = 0;
let lastEnvCheckMs = 0;
let lastEnvDiagnostics = { ...DEFAULT_ENV_DIAGNOSTICS };

function post(msg: WorkerOutboundMessage): void {
  self.postMessage(msg);
}

async function initEngine(nextConfig: TrackingEngineConfig): Promise<void> {
  config = { ...nextConfig };
  trackManager = new PoseTrackContinuityManager(config);

  if (poseLandmarker) {
    poseLandmarker.close();
    poseLandmarker = null;
  }

  post({
    type: "INIT_PROGRESS",
    stage: "loading_wasm",
    detail: "Loading MediaPipe Vision WASM runtime...",
  });

  const vision = await FilesetResolver.forVisionTasks("/wasm/mediapipe");

  post({
    type: "INIT_PROGRESS",
    stage: "loading_model",
    detail: "Loading Pose Landmarker model...",
  });

  const modelAssetPath =
    config.modelComplexity === "full"
      ? "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task"
      : "/models/pose_landmarker_lite.task";

  const tryCreate = async (delegate: "GPU" | "CPU") => {
    const gpuCanvas =
      delegate === "GPU" && typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(1, 1)
        : undefined;

    return PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate,
      },
      canvas: gpuCanvas,
      runningMode: "VIDEO",
      numPoses: config.numPoses,
      minPoseDetectionConfidence: config.minPoseDetectionConfidence,
      minPosePresenceConfidence: config.minPosePresenceConfidence,
      minTrackingConfidence: config.minTrackingConfidence,
      outputSegmentationMasks: false,
    });
  };

  if (config.preferredDelegate === "CPU") {
    poseLandmarker = await tryCreate("CPU");
    activeDelegate = "CPU";
  } else {
    try {
      poseLandmarker = await tryCreate("GPU");
      activeDelegate = "GPU";
    } catch {
      poseLandmarker = await tryCreate("CPU");
      activeDelegate = "CPU";
    }
  }

  if (config.enableOpenCvDiagnostics) {
    post({
      type: "INIT_PROGRESS",
      stage: "loading_opencv",
      detail: "Initializing OpenCV.js frame diagnostics...",
    });
    await openCvEngine.initialize("/vendor/opencv/opencv.js");
  }

  if (typeof OffscreenCanvas !== "undefined") {
    diagCanvas = new OffscreenCanvas(320, 180);
    diagCtx = diagCanvas.getContext("2d", { willReadFrequently: true });
  }

  post({
    type: "INIT_PROGRESS",
    stage: "ready",
    detail: "Vision engine ready",
  });
  post({
    type: "READY",
    delegate: activeDelegate,
    openCvActive: openCvEngine.isReady(),
  });
}

function handleProcessFrame(msg: Extract<WorkerInboundMessage, { type: "PROCESS_FRAME" }>): void {
  const { frameId, timestampMs, imageBitmap, processingWidth, processingHeight } = msg;

  try {
    if (!poseLandmarker) {
      return;
    }

    // Ensure strictly monotonic timestamps required by MediaPipe VIDEO mode
    const monotonicTimestamp = Math.max(timestampMs, lastFrameTimestamp + 1);
    const frameDeltaMs = lastFrameTimestamp > 0 ? monotonicTimestamp - lastFrameTimestamp : 33.3;
    lastFrameTimestamp = monotonicTimestamp;

    const instantFps = 1000 / Math.max(frameDeltaMs, 1);
    rollingFps = rollingFps === 0 ? instantFps : rollingFps * 0.85 + instantFps * 0.15;

    // 1. Run OpenCV environment diagnostics every ~200ms (5Hz) to save CPU while keeping exposure/blur current
    let openCvLatencyMs = 0;
    if (
      config.enableOpenCvDiagnostics &&
      openCvEngine.isReady() &&
      diagCtx &&
      monotonicTimestamp - lastEnvCheckMs >= 180
    ) {
      const ocvStart = performance.now();
      diagCtx.drawImage(imageBitmap, 0, 0, 320, 180);
      const imageData = diagCtx.getImageData(0, 0, 320, 180);
      lastEnvDiagnostics = openCvEngine.analyzeFrame(imageData);
      openCvLatencyMs = performance.now() - ocvStart;
      lastEnvCheckMs = monotonicTimestamp;
    }

    // 2. Run MediaPipe Pose Landmarker synchronously on transferred ImageBitmap
    const mpStart = performance.now();
    const result = poseLandmarker.detectForVideo(imageBitmap, monotonicTimestamp);
    const inferenceLatencyMs = performance.now() - mpStart;

    const packet = trackManager.processDetection({
      frameId,
      timestampMs: monotonicTimestamp,
      poses2D: result.landmarks ?? [],
      posesWorld: result.worldLandmarks ?? [],
      environment: lastEnvDiagnostics,
      fps: Number(rollingFps.toFixed(1)),
      inferenceLatencyMs: Number(inferenceLatencyMs.toFixed(2)),
      openCvLatencyMs: Number(openCvLatencyMs.toFixed(2)),
      delegate: activeDelegate,
      processingWidth,
      processingHeight,
    });

    result.close?.();
    post({ type: "FRAME_RESULT", packet });
  } catch (err) {
    post({
      type: "ERROR",
      fatal: false,
      message: err instanceof Error ? err.message : "Frame inference failed",
    });
  } finally {
    // Prevent graphics/texture memory leaks
    imageBitmap.close();
  }
}

self.onmessage = async (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;

  switch (msg.type) {
    case "INIT": {
      try {
        await initEngine(msg.config);
      } catch (err) {
        post({
          type: "ERROR",
          fatal: true,
          message:
            err instanceof Error
              ? err.message
              : "Failed to initialize MediaPipe/OpenCV worker",
        });
      }
      break;
    }
    case "UPDATE_CONFIG": {
      config = { ...config, ...msg.config };
      trackManager.updateConfig(msg.config);
      if (poseLandmarker) {
        await poseLandmarker.setOptions({
          numPoses: config.numPoses,
          minPoseDetectionConfidence: config.minPoseDetectionConfidence,
          minPosePresenceConfidence: config.minPosePresenceConfidence,
          minTrackingConfidence: config.minTrackingConfidence,
        });
      }
      break;
    }
    case "PROCESS_FRAME": {
      handleProcessFrame(msg);
      break;
    }
    case "RESET_TRACKING": {
      trackManager.reset();
      break;
    }
    case "CLOSE": {
      poseLandmarker?.close();
      poseLandmarker = null;
      openCvEngine.dispose();
      trackManager.reset();
      break;
    }
  }
};
