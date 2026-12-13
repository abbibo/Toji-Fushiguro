import {
  DEFAULT_TRACKING_CONFIG,
  DelegateMode,
  TrackingEngineConfig,
  TrackingFramePacket,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from "./types";

export type CameraErrorCode =
  | "unsupported"
  | "permission_denied"
  | "no_camera"
  | "camera_busy"
  | "stream_ended"
  | "worker_error";

export interface CameraControllerCallbacks {
  onStatusChange?: (status: {
    phase:
      | "idle"
      | "requesting_camera"
      | "loading_models"
      | "active"
      | "paused"
      | "error";
    detail: string;
    delegate?: DelegateMode;
    modelComplexity?: "lite" | "full";
    openCvActive?: boolean;
    errorCode?: CameraErrorCode;
  }) => void;
  onPacket: (packet: TrackingFramePacket) => void;
}

export interface VideoDeviceOption {
  deviceId: string;
  label: string;
}

export function mapMediaError(error: unknown): {
  code: CameraErrorCode;
  message: string;
} {
  if (!error || typeof error !== "object") {
    return { code: "worker_error", message: "Unable to access camera." };
  }
  const err = error as { name?: string; message?: string };
  switch (err.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return {
        code: "permission_denied",
        message:
          "Camera permission was denied. Enable camera access in your browser site settings or try Simulator Mode.",
      };
    case "NotFoundError":
    case "DevicesNotFoundError":
      return {
        code: "no_camera",
        message:
          "No camera hardware detected. Connect a webcam or switch to Simulator Mode to test live AI form coaching.",
      };
    case "NotReadableError":
    case "TrackStartError":
      return {
        code: "camera_busy",
        message:
          "Camera is currently in use by another application. Close other video apps and retry.",
      };
    default:
      return {
        code: "worker_error",
        message: err.message || "Camera initialization error.",
      };
  }
}

export async function listVideoDevices(): Promise<VideoDeviceOption[]> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.enumerateDevices
  ) {
    return [];
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === "videoinput")
    .map((d, idx) => ({
      deviceId: d.deviceId,
      label: d.label || `Camera ${idx + 1}`,
    }));
}

/**
 * Computes aspect-ratio-preserving processing dimensions so 4:3 laptop webcams
 * and 9:16 mobile portrait cameras are never stretched or cropped before MediaPipe
 * inference.
 */
export function computeAspectPreservedDims(
  videoWidth: number,
  videoHeight: number,
  targetLongSide: number
): { width: number; height: number } {
  if (videoWidth <= 0 || videoHeight <= 0) {
    return { width: targetLongSide, height: Math.round((targetLongSide * 9) / 16) };
  }
  if (videoWidth >= videoHeight) {
    const width = targetLongSide;
    const height = Math.max(120, Math.round((videoHeight / videoWidth) * width));
    return { width, height };
  }
  const height = targetLongSide;
  const width = Math.max(120, Math.round((videoWidth / videoHeight) * height));
  return { width, height };
}

/**
 * Coordinates WebRTC camera capture, aspect-preserving downscaling with canvas
 * fallback, zero-copy ImageBitmap dispatch to the Vision Web Worker, and
 * deterministic resource teardown.
 */
export class CameraTrackingController {
  private worker: Worker | null = null;
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private fallbackCanvas: HTMLCanvasElement | null = null;
  private fallbackCtx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private isPaused = false;
  private isDisposed = false;
  private isModelReady = false;
  private isWorkerInflight = false;
  private frameCounter = 0;
  private lastVideoTime = -1;
  private targetLongSide = 640;
  private slowFrameStreak = 0;
  private fastFrameStreak = 0;
  private config: TrackingEngineConfig;

  constructor(
    private readonly callbacks: CameraControllerCallbacks,
    initialConfig: Partial<TrackingEngineConfig> = {}
  ) {
    this.config = { ...DEFAULT_TRACKING_CONFIG, ...initialConfig };
  }

  public async start(
    videoElement: HTMLVideoElement,
    deviceId?: string
  ): Promise<void> {
    this.isDisposed = false;
    this.isPaused = false;
    this.videoEl = videoElement;

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      this.callbacks.onStatusChange?.({
        phase: "error",
        detail: "Camera API is unavailable in this browser context.",
        errorCode: "unsupported",
      });
      return;
    }

    try {
      this.callbacks.onStatusChange?.({
        phase: "requesting_camera",
        detail: "Requesting local camera access...",
      });

      this.stopStreamOnly();

      const constraints: MediaStreamConstraints = {
        audio: false,
        video: deviceId
          ? {
              deviceId: { exact: deviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30, max: 30 },
            }
          : {
              facingMode: "user",
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30, max: 30 },
            },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (this.isDisposed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      this.stream = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          if (!this.isDisposed) {
            this.callbacks.onStatusChange?.({
              phase: "error",
              detail: "Camera feed disconnected mid-session.",
              errorCode: "stream_ended",
            });
          }
        };
      }

      videoElement.srcObject = stream;
      videoElement.muted = true;
      videoElement.playsInline = true;
      await videoElement.play();

      this.callbacks.onStatusChange?.({
        phase: "loading_models",
        detail: "Initializing MediaPipe & OpenCV Web Worker...",
      });

      await this.ensureWorkerInitialized();
      if (this.isDisposed) return;

      this.scheduleNextFrame();
    } catch (err) {
      const mapped = mapMediaError(err);
      this.callbacks.onStatusChange?.({
        phase: "error",
        detail: mapped.message,
        errorCode: mapped.code,
      });
    }
  }

  private ensureWorkerInitialized(): Promise<void> {
    if (this.worker && this.isModelReady) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      if (!this.worker) {
        this.worker = new Worker(
          new URL("../../workers/vision.worker.ts", import.meta.url),
          { type: "module" }
        );
      }

      const worker = this.worker;
      worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
        if (this.isDisposed) return;
        const msg = event.data;

        if (msg.type === "INIT_PROGRESS") {
          this.callbacks.onStatusChange?.({
            phase: "loading_models",
            detail: msg.detail,
          });
        } else if (msg.type === "READY") {
          this.isModelReady = true;
          this.callbacks.onStatusChange?.({
            phase: "active",
            detail: `Live tracking active (${msg.delegate} · ${msg.modelComplexity}${
              msg.openCvActive ? " + OpenCV" : ""
            })`,
            delegate: msg.delegate,
            modelComplexity: msg.modelComplexity,
            openCvActive: msg.openCvActive,
          });
          resolve();
        } else if (msg.type === "FRAME_RESULT") {
          this.isWorkerInflight = false;
          this.adaptResolution(msg.packet.telemetry.inferenceLatencyMs);
          this.callbacks.onPacket(msg.packet);
        } else if (msg.type === "ERROR") {
          this.isWorkerInflight = false;
          if (msg.fatal) {
            this.callbacks.onStatusChange?.({
              phase: "error",
              detail: msg.message,
              errorCode: "worker_error",
            });
            reject(new Error(msg.message));
          }
        }
      };

      worker.onerror = (err) => {
        this.isWorkerInflight = false;
        this.callbacks.onStatusChange?.({
          phase: "error",
          detail: err.message || "Vision worker crashed.",
          errorCode: "worker_error",
        });
        reject(new Error(err.message || "Worker error"));
      };

      const initMsg: WorkerInboundMessage = {
        type: "INIT",
        config: this.config,
      };
      worker.postMessage(initMsg);
    });
  }

  private adaptResolution(latencyMs: number): void {
    if (latencyMs > 55) {
      this.slowFrameStreak++;
      this.fastFrameStreak = 0;
      if (this.slowFrameStreak >= 20 && this.targetLongSide > 480) {
        this.targetLongSide = 480;
        this.slowFrameStreak = 0;
      }
    } else if (latencyMs > 0 && latencyMs < 20) {
      this.fastFrameStreak++;
      this.slowFrameStreak = 0;
      if (this.fastFrameStreak >= 45 && this.targetLongSide < 640) {
        this.targetLongSide = 640;
        this.fastFrameStreak = 0;
      }
    } else {
      this.slowFrameStreak = 0;
      this.fastFrameStreak = 0;
    }
  }

  /**
   * Captures an aspect-preserving ImageBitmap from the live video element, falling
   * back to an intermediate HTMLCanvasElement when browser `createImageBitmap`
   * resize options throw or fail on video frames.
   */
  private async captureVideoBitmap(
    video: HTMLVideoElement,
    width: number,
    height: number
  ): Promise<ImageBitmap> {
    try {
      const bitmap = await createImageBitmap(video, {
        resizeWidth: width,
        resizeHeight: height,
        resizeQuality: "low",
      });
      if (bitmap.width > 0 && bitmap.height > 0) {
        return bitmap;
      }
      bitmap.close();
    } catch {
      // Fallback to manual canvas draw below
    }

    if (!this.fallbackCanvas && typeof document !== "undefined") {
      this.fallbackCanvas = document.createElement("canvas");
      this.fallbackCtx = this.fallbackCanvas.getContext("2d", {
        willReadFrequently: false,
      });
    }

    if (this.fallbackCanvas && this.fallbackCtx) {
      if (
        this.fallbackCanvas.width !== width ||
        this.fallbackCanvas.height !== height
      ) {
        this.fallbackCanvas.width = width;
        this.fallbackCanvas.height = height;
      }
      this.fallbackCtx.drawImage(video, 0, 0, width, height);
      return createImageBitmap(this.fallbackCanvas);
    }

    return createImageBitmap(video);
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed) return;

    this.rafId = requestAnimationFrame(() => {
      void this.tick();
    });
  }

  private async tick(): Promise<void> {
    if (this.isDisposed) return;

    if (
      !this.isPaused &&
      this.isModelReady &&
      !this.isWorkerInflight &&
      this.worker &&
      this.videoEl &&
      this.videoEl.readyState >= 2 &&
      this.videoEl.videoWidth > 0 &&
      this.videoEl.videoHeight > 0 &&
      this.videoEl.currentTime !== this.lastVideoTime
    ) {
      this.lastVideoTime = this.videoEl.currentTime;
      this.isWorkerInflight = true;

      const dims = computeAspectPreservedDims(
        this.videoEl.videoWidth,
        this.videoEl.videoHeight,
        this.targetLongSide
      );

      try {
        const bitmap = await this.captureVideoBitmap(
          this.videoEl,
          dims.width,
          dims.height
        );
        if (this.isDisposed || !this.worker) {
          bitmap.close();
          this.isWorkerInflight = false;
          return;
        }
        const msg: WorkerInboundMessage = {
          type: "PROCESS_FRAME",
          frameId: ++this.frameCounter,
          timestampMs: performance.now(),
          imageBitmap: bitmap,
          processingWidth: bitmap.width,
          processingHeight: bitmap.height,
        };
        this.worker.postMessage(msg, [bitmap]);
      } catch {
        this.isWorkerInflight = false;
      }
    }

    this.scheduleNextFrame();
  }

  public updateConfig(patch: Partial<TrackingEngineConfig>): void {
    this.config = { ...this.config, ...patch };
    if (this.worker && this.isModelReady) {
      this.worker.postMessage({
        type: "UPDATE_CONFIG",
        config: patch,
      } satisfies WorkerInboundMessage);
    }
  }

  public pause(): void {
    this.isPaused = true;
    this.callbacks.onStatusChange?.({
      phase: "paused",
      detail: "Tracking paused",
    });
  }

  public resume(): void {
    this.isPaused = false;
    this.callbacks.onStatusChange?.({
      phase: "active",
      detail: "Live tracking resumed",
    });
  }

  public resetTracking(): void {
    this.worker?.postMessage({
      type: "RESET_TRACKING",
    } satisfies WorkerInboundMessage);
  }

  private stopStreamOnly(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopStreamOnly();
    this.videoEl = null;
    this.fallbackCanvas = null;
    this.fallbackCtx = null;
    if (this.worker) {
      try {
        this.worker.postMessage({ type: "CLOSE" } satisfies WorkerInboundMessage);
      } catch {
        // Ignore if worker already terminated
      }
      this.worker.terminate();
      this.worker = null;
    }
    this.isModelReady = false;
    this.isWorkerInflight = false;
  }
}
