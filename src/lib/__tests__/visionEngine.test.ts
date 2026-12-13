import { describe, expect, it } from "vitest";
import { OneEuroScalarFilter, PoseLandmarkSmoother } from "@/lib/vision/oneEuroFilter";
import {
  classifyLighting,
  classifySharpness,
  CvMatLike,
  CvNamespaceLike,
  OpenCvDiagnosticsEngine,
} from "@/lib/vision/openCvDiagnostics";
import { generateSyntheticPoseFrame } from "@/lib/vision/poseSimulator";
import { PoseTrackContinuityManager } from "@/lib/vision/trackingEngine";
import { DEFAULT_TRACKING_CONFIG, POSE_LANDMARK } from "@/lib/vision/types";

describe("OneEuroScalarFilter & PoseLandmarkSmoother", () => {
  it("suppresses high-frequency static jitter while preserving clean values", () => {
    const filter = new OneEuroScalarFilter(1.4, 0.08, 1.0);
    const noisyInputs = [0.5, 0.512, 0.489, 0.511, 0.491, 0.508];
    const outputs = noisyInputs.map((v, idx) => filter.filter(v, idx * 33));
    const maxDeviation = Math.max(...outputs.slice(1).map((v) => Math.abs(v - 0.5)));
    expect(maxDeviation).toBeLessThan(0.01);
  });

  it("interpolates temporary occlusion within grace window and clears after expiry", () => {
    const smoother = new PoseLandmarkSmoother(33, 1.4, 0.08);
    const cleanPose = generateSyntheticPoseFrame("standard_clean", 0);

    const frame1 = smoother.smooth(cleanPose, 100, 0.5, 350);
    expect(frame1[POSE_LANDMARK.LEFT_ELBOW].isInterpolated).toBe(false);

    const occludedPose = cleanPose.map((lm, i) =>
      i === POSE_LANDMARK.LEFT_ELBOW ? { ...lm, visibility: 0.1, presence: 0.1 } : lm
    );

    const withinGrace = smoother.smooth(occludedPose, 250, 0.5, 350);
    expect(withinGrace[POSE_LANDMARK.LEFT_ELBOW].isInterpolated).toBe(true);
    expect(withinGrace[POSE_LANDMARK.LEFT_ELBOW].visibility).toBeGreaterThan(0.1);

    const pastGrace = smoother.smooth(occludedPose, 700, 0.5, 350);
    expect(pastGrace[POSE_LANDMARK.LEFT_ELBOW].isInterpolated).toBe(false);
    expect(pastGrace[POSE_LANDMARK.LEFT_ELBOW].visibility).toBe(0.1);
  });
});

describe("PoseTrackContinuityManager", () => {
  it("preserves stable trackId across frames and isolates primary athlete", () => {
    const manager = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const pose1 = generateSyntheticPoseFrame("standard_clean", 0);
    const pose2 = pose1.map((lm) => ({ ...lm, x: lm.x + 0.35 }));

    const p1 = manager.processDetection({
      frameId: 1,
      timestampMs: 100,
      poses2D: [pose1, pose2],
      posesWorld: [pose1, pose2],
      fps: 30,
      inferenceLatencyMs: 10,
      openCvLatencyMs: 2,
      delegate: "CPU",
      processingWidth: 640,
      processingHeight: 360,
    });

    const p2 = manager.processDetection({
      frameId: 2,
      timestampMs: 133,
      poses2D: [pose2, pose1], // swapped array order in MediaPipe output
      posesWorld: [pose2, pose1],
      fps: 30,
      inferenceLatencyMs: 10,
      openCvLatencyMs: 2,
      delegate: "CPU",
      processingWidth: 640,
      processingHeight: 360,
    });

    expect(p1.trackId).toBe("athlete-1");
    expect(p2.trackId).toBe("athlete-1");
    expect(p2.detectedPersonCount).toBe(2);
    expect(p2.trackingStatus).toBe("tracking");
  });

  it("reports no_person cleanly when poses array is empty", () => {
    const manager = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const res = manager.processDetection({
      frameId: 1,
      timestampMs: 100,
      poses2D: [],
      posesWorld: [],
      fps: 30,
      inferenceLatencyMs: 5,
      openCvLatencyMs: 1,
      delegate: "CPU",
      processingWidth: 640,
      processingHeight: 360,
    });
    expect(res.trackingStatus).toBe("no_person");
    expect(res.trackId).toBeNull();
  });
});

describe("OpenCvDiagnosticsEngine", () => {
  it("computes luminance/blur and deletes every temporary cv.Mat without leaks", () => {
    let allocated = 0;
    let deleted = 0;

    class FakeMat implements CvMatLike {
      rows = 10;
      cols = 10;
      data = new Uint8Array(100);
      data64F = new Float64Array([142]);
      constructor() {
        allocated += 1;
      }
      delete() {
        deleted += 1;
      }
    }

    const fakeCv: CvNamespaceLike = {
      Mat: FakeMat,
      CV_64F: 6,
      COLOR_RGBA2GRAY: 11,
      matFromImageData: () => new FakeMat(),
      cvtColor: () => undefined,
      meanStdDev: (_src, mean, stddev) => {
        mean.data64F[0] = 138;
        stddev.data64F[0] = 38;
      },
      Laplacian: () => undefined,
      absdiff: () => undefined,
      mean: () => [2.5],
    };

    const engine = new OpenCvDiagnosticsEngine(fakeCv);
    const fakeImg = {
      width: 320,
      height: 180,
      data: new Uint8ClampedArray(320 * 180 * 4),
    } as ImageData;

    const r1 = engine.analyzeFrame(fakeImg);
    const r2 = engine.analyzeFrame(fakeImg);

    expect(r1.openCvActive).toBe(true);
    expect(r1.lightingStatus).toBe("good");
    expect(r2.cameraMotionScore).toBe(2.5);

    engine.dispose();
    expect(deleted).toBe(allocated);
    expect(classifyLighting(25, 30)).toBe("too_dark");
    expect(classifySharpness(18)).toBe("blurry");
  });
});
