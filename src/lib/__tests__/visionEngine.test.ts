import { describe, expect, it } from "vitest";
import { computeAspectPreservedDims } from "@/lib/vision/cameraController";
import {
  computeMovementMetrics,
  createKinematicsContext,
} from "@/lib/vision/kinematics";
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
    const filter = new OneEuroScalarFilter(1.6, 0.08, 1.0);
    const noisyInputs = [0.5, 0.512, 0.489, 0.511, 0.491, 0.508];
    const outputs = noisyInputs.map((v, idx) => filter.filter(v, idx * 33));
    const maxDeviation = Math.max(...outputs.slice(1).map((v) => Math.abs(v - 0.5)));
    expect(maxDeviation).toBeLessThan(0.01);
  });

  it("applies visibility-scaled continuous damping instead of abrupt raw snapping", () => {
    const smoother = new PoseLandmarkSmoother(33, 1.6, 0.08);
    const cleanPose = generateSyntheticPoseFrame("standard_clean", 0);

    smoother.smooth(cleanPose, 100, 0.38, 450);

    // Dip visibility into low-vis continuous range [0.22..0.38) with noisy spike
    const lowVisNoisy = cleanPose.map((lm, i) =>
      i === POSE_LANDMARK.LEFT_ELBOW
        ? { ...lm, x: lm.x + 0.06, visibility: 0.28, presence: 0.8 }
        : lm
    );

    const damped = smoother.smooth(lowVisNoisy, 133, 0.38, 450);
    const delta = Math.abs(
      damped[POSE_LANDMARK.LEFT_ELBOW].x - cleanPose[POSE_LANDMARK.LEFT_ELBOW].x
    );
    expect(delta).toBeLessThan(0.025);
    expect(damped[POSE_LANDMARK.LEFT_ELBOW].isInterpolated).toBe(false);
  });

  it("interpolates true dropout within occlusion grace window and resets smoothly after", () => {
    const smoother = new PoseLandmarkSmoother(33, 1.6, 0.08);
    const cleanPose = generateSyntheticPoseFrame("standard_clean", 0);

    const frame1 = smoother.smooth(cleanPose, 100, 0.38, 450);
    expect(frame1[POSE_LANDMARK.LEFT_ELBOW].isInterpolated).toBe(false);

    const occludedPose = cleanPose.map((lm, i) =>
      i === POSE_LANDMARK.LEFT_ELBOW ? { ...lm, visibility: 0.08, presence: 0.1 } : lm
    );

    const withinGrace = smoother.smooth(occludedPose, 300, 0.38, 450);
    expect(withinGrace[POSE_LANDMARK.LEFT_ELBOW].isInterpolated).toBe(true);
    expect(withinGrace[POSE_LANDMARK.LEFT_ELBOW].visibility).toBeGreaterThan(0.08);

    const pastGrace = smoother.smooth(occludedPose, 900, 0.38, 450);
    expect(pastGrace[POSE_LANDMARK.LEFT_ELBOW].isInterpolated).toBe(false);
  });
});

describe("Aspect Ratio, Dominant Chain & Framing Bounds", () => {
  it("preserves 4:3 webcam and 9:16 mobile portrait aspect ratios without stretching", () => {
    expect(computeAspectPreservedDims(640, 480, 640)).toEqual({
      width: 640,
      height: 480,
    });
    expect(computeAspectPreservedDims(720, 1280, 640)).toEqual({
      width: 360,
      height: 640,
    });
    expect(computeAspectPreservedDims(1280, 720, 640)).toEqual({
      width: 640,
      height: 360,
    });
  });

  it("maintains tracking via dominant kinetic chain when far-side arm is occluded in side/45 view", () => {
    const manager = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const pose = generateSyntheticPoseFrame("standard_clean", 0.4);
    // Simulate far-side right arm occluded while left chain stays clean
    pose[POSE_LANDMARK.RIGHT_ELBOW].visibility = 0.15;
    pose[POSE_LANDMARK.RIGHT_WRIST].visibility = 0.15;

    const pkt = manager.processDetection({
      frameId: 1,
      timestampMs: 100,
      poses2D: [pose],
      posesWorld: [pose],
      fps: 30,
      inferenceLatencyMs: 12,
      openCvLatencyMs: 2,
      delegate: "GPU",
      modelComplexity: "full",
      processingWidth: 640,
      processingHeight: 480,
    });

    expect(pkt.trackingStatus).toBe("tracking");
    expect(pkt.framingStatus).toBe("optimal");
    expect(pkt.telemetry.modelComplexity).toBe("full");
  });

  it("detects edge-clipped and too-far framing states with actionable guidance", () => {
    const manager = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const clippedPose = generateSyntheticPoseFrame("standard_clean", 0).map((lm) => ({
      ...lm,
      x: lm.x + 0.31, // pushes ankles past 0.98 right border
    }));

    const clippedPkt = manager.processDetection({
      frameId: 1,
      timestampMs: 100,
      poses2D: [clippedPose],
      posesWorld: [clippedPose],
      fps: 30,
      inferenceLatencyMs: 10,
      openCvLatencyMs: 2,
      delegate: "CPU",
      processingWidth: 640,
      processingHeight: 360,
    });

    expect(clippedPkt.framingStatus).toBe("edge_clipped");
    expect(clippedPkt.framingGuidance).toContain("frame edge");

    const farManager = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const tinyPose = generateSyntheticPoseFrame("standard_clean", 0).map((lm) => ({
      ...lm,
      x: 0.5 + (lm.x - 0.5) * 0.2,
      y: 0.5 + (lm.y - 0.5) * 0.2,
    }));

    const farPkt = farManager.processDetection({
      frameId: 1,
      timestampMs: 100,
      poses2D: [tinyPose],
      posesWorld: [tinyPose],
      fps: 30,
      inferenceLatencyMs: 10,
      openCvLatencyMs: 2,
      delegate: "CPU",
      processingWidth: 640,
      processingHeight: 360,
    });

    expect(farPkt.framingStatus).toBe("too_far");
    expect(farPkt.framingGuidance).toContain("Move closer");
  });

  it("keeps 3D world elbow angle consistent when visibility crosses 0.55 boundary", () => {
    const basePose = generateSyntheticPoseFrame("standard_clean", 0.35).map(
      (lm, index) => ({
        index,
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility ?? 0.9,
        presence: lm.presence ?? 0.9,
        isInterpolated: false,
      })
    );

    const worldPose = basePose.map((lm) => ({ ...lm, z: lm.z * 1.8 }));

    const hiVis = basePose.map((lm) => ({ ...lm, visibility: 0.62 }));
    const loVis = basePose.map((lm) => ({ ...lm, visibility: 0.44 }));

    const mHi = computeMovementMetrics(hiVis, worldPose, 100, createKinematicsContext());
    const mLo = computeMovementMetrics(loVis, worldPose, 133, createKinematicsContext());

    expect(mHi.leftElbowAngleDeg).not.toBeNull();
    expect(mLo.leftElbowAngleDeg).not.toBeNull();
    expect(Math.abs(mHi.leftElbowAngleDeg! - mLo.leftElbowAngleDeg!)).toBeLessThan(0.01);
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
      poses2D: [pose2, pose1],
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
    expect(res.framingStatus).toBe("no_person");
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
