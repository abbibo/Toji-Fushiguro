import { EnvironmentDiagnostics, LightingStatus, SharpnessStatus } from "./types";

export interface CvMatLike {
  rows: number;
  cols: number;
  data: Uint8Array;
  data64F: Float64Array;
  delete(): void;
}

export interface CvNamespaceLike {
  Mat: new (rows?: number, cols?: number, type?: number) => CvMatLike;
  CV_64F: number;
  COLOR_RGBA2GRAY: number;
  matFromImageData(imageData: ImageData): CvMatLike;
  cvtColor(src: CvMatLike, dst: CvMatLike, code: number): void;
  meanStdDev(src: CvMatLike, mean: CvMatLike, stddev: CvMatLike): void;
  Laplacian(src: CvMatLike, dst: CvMatLike, ddepth: number): void;
  absdiff(src1: CvMatLike, src2: CvMatLike, dst: CvMatLike): void;
  mean(src: CvMatLike): number[];
}

export const DEFAULT_ENV_DIAGNOSTICS: EnvironmentDiagnostics = {
  meanLuminance: 128,
  contrastStdDev: 42,
  blurVariance: 120,
  cameraMotionScore: 0,
  lightingStatus: "good",
  sharpnessStatus: "sharp",
  openCvActive: false,
};

export function classifyLighting(
  meanLuminance: number,
  contrastStdDev: number
): LightingStatus {
  if (meanLuminance < 42) return "too_dark";
  if (meanLuminance > 228) return "too_bright";
  if (contrastStdDev < 18) return "low_contrast";
  return "good";
}

export function classifySharpness(blurVariance: number): SharpnessStatus {
  return blurVariance < 35 ? "blurry" : "sharp";
}

/**
 * Loads the self-hosted OpenCV.js UMD bundle inside a Web Worker without triggering
 * bundler Node-polyfill issues, returning the initialized OpenCV WASM namespace.
 */
export async function loadOpenCvRuntime(
  bundleUrl = "/vendor/opencv/opencv.js"
): Promise<CvNamespaceLike | null> {
  const g = globalThis as unknown as {
    cv?: unknown;
    Module?: Record<string, unknown>;
  };

  if (g.cv && typeof (g.cv as CvNamespaceLike).Mat === "function") {
    return g.cv as CvNamespaceLike;
  }

  try {
    const response = await fetch(bundleUrl, { cache: "force-cache" });
    if (!response.ok) return null;
    const scriptText = await response.text();

    // Provide minimal Module hook expected by Emscripten UMD when initializing in a worker
    g.Module = g.Module ?? {};
    const indirectEval = eval;
    indirectEval(scriptText);

    const candidate = g.cv;
    if (!candidate) return null;

    const resolved =
      candidate instanceof Promise
        ? await candidate
        : typeof (candidate as { then?: unknown }).then === "function"
        ? await (candidate as Promise<CvNamespaceLike>)
        : (candidate as CvNamespaceLike);

    if (resolved && typeof resolved.Mat === "function") {
      g.cv = resolved;
      return resolved;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Analyzes frame exposure, contrast, Laplacian sharpness, and inter-frame camera
 * motion using OpenCV.js matrices with deterministic WASM heap cleanup.
 */
export class OpenCvDiagnosticsEngine {
  private cv: CvNamespaceLike | null = null;
  private prevGray: CvMatLike | null = null;
  private prevDims: { width: number; height: number } | null = null;

  constructor(cvOverride?: CvNamespaceLike | null) {
    this.cv = cvOverride ?? null;
  }

  public async initialize(bundleUrl?: string): Promise<boolean> {
    if (this.cv) return true;
    this.cv = await loadOpenCvRuntime(bundleUrl);
    return this.cv !== null;
  }

  public isReady(): boolean {
    return this.cv !== null;
  }

  public analyzeFrame(imageData: ImageData): EnvironmentDiagnostics {
    if (!this.cv) {
      return { ...DEFAULT_ENV_DIAGNOSTICS, openCvActive: false };
    }

    const cv = this.cv;
    let src: CvMatLike | null = null;
    let gray: CvMatLike | null = null;
    let meanMat: CvMatLike | null = null;
    let stdMat: CvMatLike | null = null;
    let laplacian: CvMatLike | null = null;
    let lapMean: CvMatLike | null = null;
    let lapStd: CvMatLike | null = null;
    let diff: CvMatLike | null = null;

    try {
      src = cv.matFromImageData(imageData);
      gray = new cv.Mat();
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

      meanMat = new cv.Mat();
      stdMat = new cv.Mat();
      cv.meanStdDev(gray, meanMat, stdMat);
      const meanLuminance = Number(meanMat.data64F[0] ?? 128);
      const contrastStdDev = Number(stdMat.data64F[0] ?? 40);

      laplacian = new cv.Mat();
      lapMean = new cv.Mat();
      lapStd = new cv.Mat();
      cv.Laplacian(gray, laplacian, cv.CV_64F);
      cv.meanStdDev(laplacian, lapMean, lapStd);
      const lapStdVal = Number(lapStd.data64F[0] ?? 10);
      const blurVariance = lapStdVal * lapStdVal;

      let cameraMotionScore = 0;
      if (
        this.prevGray &&
        this.prevDims?.width === imageData.width &&
        this.prevDims?.height === imageData.height
      ) {
        diff = new cv.Mat();
        cv.absdiff(gray, this.prevGray, diff);
        const diffMean = cv.mean(diff);
        cameraMotionScore = Number(diffMean[0] ?? 0);
      }

      if (this.prevGray) {
        this.prevGray.delete();
        this.prevGray = null;
      }
      this.prevGray = gray;
      this.prevDims = { width: imageData.width, height: imageData.height };
      gray = null; // Ownership transferred to this.prevGray

      return {
        meanLuminance,
        contrastStdDev,
        blurVariance,
        cameraMotionScore,
        lightingStatus: classifyLighting(meanLuminance, contrastStdDev),
        sharpnessStatus: classifySharpness(blurVariance),
        openCvActive: true,
      };
    } catch {
      return { ...DEFAULT_ENV_DIAGNOSTICS, openCvActive: false };
    } finally {
      src?.delete();
      gray?.delete();
      meanMat?.delete();
      stdMat?.delete();
      laplacian?.delete();
      lapMean?.delete();
      lapStd?.delete();
      diff?.delete();
    }
  }

  public dispose(): void {
    if (this.prevGray) {
      this.prevGray.delete();
      this.prevGray = null;
    }
    this.prevDims = null;
  }
}
