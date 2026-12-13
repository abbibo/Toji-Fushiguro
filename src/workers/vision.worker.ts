/// <reference lib="webworker" />

import {
  FilesetResolver,
  PoseLandmarker,
  type WasmFileset,
} from "@mediapipe/tasks-vision";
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
let activeModelComplexity: "lite" | "full" = "full";
const openCvEngine = new OpenCvDiagnosticsEngine();
let trackManager = new PoseTrackContinuityManager(config);

let diagCanvas: OffscreenCanvas | null = null;
let diagCtx: OffscreenCanvasRenderingContext2D | null = null;
let enhanceCanvas: OffscreenCanvas | null = null;
let enhanceCtx: OffscreenCanvasRenderingContext2D | null = null;

let lastFrameTimestamp = 0;
let rollingFps = 0;
let lastEnvCheckMs = 0;
let lastEnvDiagnostics = { ...DEFAULT_ENV_DIAGNOSTICS };

function post(msg: WorkerOutboundMessage): void {
  self.postMessage(msg);
}

/**
 * Loads MediaPipe's WASM ModuleFactory cleanly inside an ES module Web Worker
 * (avoiding MediaPipe's internal `document.createElement("script")` bug when
 * `importScripts` is undefined).
 */
async function resolveWorkerVisionWasm(): Promise<WasmFileset> {
  const g = globalThis as unknown as {
    ModuleFactory?: unknown;
  };

  if (typeof g.ModuleFactory === "function") {
    return {
      wasmLoaderPath: "",
      wasmBinaryPath: "/wasm/mediapipe/vision_wasm_module_internal.wasm",
    };
  }

  // Primary: ES module WASM loader sets globalThis.ModuleFactory & exports default
  try {
    const modUrl = "/wasm/mediapipe/vision_wasm_module_internal.js";
    const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ modUrl)) as {
      default?: unknown;
    };
    if (typeof g.ModuleFactory !== "function" && typeof mod.default === "function") {
      g.ModuleFactory = mod.default;
    }
    if (typeof g.ModuleFactory === "function") {
      return {
        wasmLoaderPath: "",
        wasmBinaryPath: "/wasm/mediapipe/vision_wasm_module_internal.wasm",
      };
    }
  } catch {
    // Fallback below
  }

  // Secondary: fetch non-module WASM JS loader and evaluate in worker scope
  try {
    const res = await fetch("/wasm/mediapipe/vision_wasm_internal.js", {
      cache: "force-cache",
    });
    if (res.ok) {
      const code = await res.text();
      const indirectEval = eval;
      indirectEval(code);
      if (typeof g.ModuleFactory === "function") {
        return {
          wasmLoaderPath: "",
          wasmBinaryPath: "/wasm/mediapipe/vision_wasm_internal.wasm",
        };
      }
    }
  } catch {
    // Final fallback to standard FilesetResolver if importScripts exists
  }

  return FilesetResolver.forVisionTasks("/wasm/mediapipe");
}

async function createPoseLandmarkerWithFallback(
  vision: WasmFileset,
  requestedComplexity: "lite" | "full",
  preferredDelegate: "AUTO" | "GPU" | "CPU"
): Promise<{
  landmarker: PoseLandmarker;
  delegate: "GPU" | "CPU";
  complexity: "lite" | "full";
}> {
  const tryCreate = async (
    complexity: "lite" | "full",
    delegate: "GPU" | "CPU"
  ) => {
    const modelAssetPath =
      complexity === "full"
        ? "/models/pose_landmarker_full.task"
        : "/models/pose_landmarker_lite.task";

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

  const attempts: Array<{ complexity: "lite" | "full"; delegate: "GPU" | "CPU" }> =
    preferredDelegate === "CPU"
      ? [
          { complexity: requestedComplexity, delegate: "CPU" },
          ...(requestedComplexity === "full"
            ? [{ complexity: "lite" as const, delegate: "CPU" as const }]
            : []),
        ]
      : preferredDelegate === "GPU"
      ? [
          { complexity: requestedComplexity, delegate: "GPU" },
          { complexity: requestedComplexity, delegate: "CPU" },
          ...(requestedComplexity === "full"
            ? [{ complexity: "lite" as const, delegate: "CPU" as const }]
            : []),
        ]
      : [
          { complexity: requestedComplexity, delegate: "GPU" },
          { complexity: requestedComplexity, delegate: "CPU" },
          ...(requestedComplexity === "full"
            ? [{ complexity: "lite" as const, delegate: "CPU" as const }]
            : []),
        ];

  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const landmarker = await tryCreate(attempt.complexity, attempt.delegate);
      return {
        landmarker,
        delegate: attempt.delegate,
        complexity: attempt.complexity,
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Unable to initialize MediaPipe PoseLandmarker.");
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

  const vision = await resolveWorkerVisionWasm();

  post({
    type: "INIT_PROGRESS",
    stage: "loading_model",
    detail: `Loading Pose Landmarker (${config.modelComplexity}) model...`,
  });

  const created = await createPoseLandmarkerWithFallback(
    vision,
    config.modelComplexity,
    config.preferredDelegate
  );
  poseLandmarker = created.landmarker;
  activeDelegate = created.delegate;
  activeModelComplexity = created.complexity;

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
    enhanceCanvas = new OffscreenCanvas(640, 360);
    enhanceCtx = enhanceCanvas.getContext("2d", { willReadFrequently: true });
  }

  post({
    type: "INIT_PROGRESS",
    stage: "ready",
    detail: "Vision engine ready",
  });
  post({
    type: "READY",
    delegate: activeDelegate,
    modelComplexity: activeModelComplexity,
    openCvActive: openCvEngine.isReady(),
  });
}

function handleProcessFrame(
  msg: Extract<WorkerInboundMessage, { type: "PROCESS_FRAME" }>
): void {
  const { frameId, timestampMs, imageBitmap, processingWidth, processingHeight } = msg;

  try {
    if (!poseLandmarker) {
      return;
    }

    const monotonicTimestamp = Math.max(timestampMs, lastFrameTimestamp + 1);
    const frameDeltaMs =
      lastFrameTimestamp > 0 ? monotonicTimestamp - lastFrameTimestamp : 33.3;
    lastFrameTimestamp = monotonicTimestamp;

    const instantFps = 1000 / Math.max(frameDeltaMs, 1);
    rollingFps =
      rollingFps === 0 ? instantFps : rollingFps * 0.85 + instantFps * 0.15;

    // 1. OpenCV environment diagnostics every ~180ms (5.5Hz)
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

    // 2. Low-light adaptive contrast/gain boost when room lighting is poor
    let inferenceInput: ImageBitmap | OffscreenCanvas = imageBitmap;
    const needsLowLightBoost =
      config.enableLowLightEnhancement &&
      openCvEngine.isReady() &&
      (lastEnvDiagnostics.meanLuminance < 68 ||
        lastEnvDiagnostics.contrastStdDev < 20);

    if (needsLowLightBoost && enhanceCanvas && enhanceCtx) {
      if (
        enhanceCanvas.width !== imageBitmap.width ||
        enhanceCanvas.height !== imageBitmap.height
      ) {
        enhanceCanvas.width = imageBitmap.width;
        enhanceCanvas.height = imageBitmap.height;
      }
      enhanceCtx.drawImage(imageBitmap, 0, 0);
      const rawData = enhanceCtx.getImageData(
        0,
        0,
        enhanceCanvas.width,
        enhanceCanvas.height
      );
      const boosted = openCvEngine.enhanceLowLightImageData(
        rawData,
        lastEnvDiagnostics.meanLuminance,
        lastEnvDiagnostics.contrastStdDev
      );
      enhanceCtx.putImageData(boosted, 0, 0);
      inferenceInput = enhanceCanvas;
      lastEnvDiagnostics = { ...lastEnvDiagnostics, lowLightEnhanced: true };
    } else {
      lastEnvDiagnostics = { ...lastEnvDiagnostics, lowLightEnhanced: false };
    }

    // 3. MediaPipe PoseLandmarker inference
    const mpStart = performance.now();
    const result = poseLandmarker.detectForVideo(
      inferenceInput,
      monotonicTimestamp
    );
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
      modelComplexity: activeModelComplexity,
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
      const complexityChanged =
        msg.config.modelComplexity &&
        msg.config.modelComplexity !== config.modelComplexity;
      const delegateChanged =
        msg.config.preferredDelegate &&
        msg.config.preferredDelegate !== config.preferredDelegate;

      config = { ...config, ...msg.config };
      trackManager.updateConfig(msg.config);

      if (complexityChanged || delegateChanged) {
        try {
          await initEngine(config);
        } catch (err) {
          post({
            type: "ERROR",
            fatal: false,
            message:
              err instanceof Error ? err.message : "Failed to switch model config",
          });
        }
      } else if (poseLandmarker) {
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
