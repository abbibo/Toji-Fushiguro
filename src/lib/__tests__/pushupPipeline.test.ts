import { describe, expect, it } from "vitest";
import { PushUpCategorySlug } from "@/lib/pushup/categories";
import { PushUpRepStateMachine } from "@/lib/pushup/repStateMachine";
import {
  generateSyntheticPoseFrame,
  SimulationPreset,
} from "@/lib/vision/poseSimulator";
import { PoseTrackContinuityManager } from "@/lib/vision/trackingEngine";
import { DEFAULT_TRACKING_CONFIG, POSE_LANDMARK } from "@/lib/vision/types";

function runSyntheticSequence(
  preset: SimulationPreset,
  cycles = 2,
  framesPerCycle = 56
) {
  const tracker = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
  const stateMachine = new PushUpRepStateMachine();

  let timestampMs = 1000;
  let lastSnapshot = null;

  // 12 stabilization frames at top lockout first
  for (let i = 0; i < 12; i++) {
    const pose = generateSyntheticPoseFrame(preset, 0, timestampMs - 1000);
    const pkt = tracker.processDetection({
      frameId: i + 1,
      timestampMs,
      poses2D: [pose],
      posesWorld: [pose],
      fps: 30,
      inferenceLatencyMs: 8,
      openCvLatencyMs: 1,
      delegate: "SIMULATOR",
      processingWidth: 640,
      processingHeight: 360,
    });
    lastSnapshot = stateMachine.processFrame(pkt);
    timestampMs += 35;
  }

  for (let c = 0; c < cycles; c++) {
    for (let f = 0; f <= framesPerCycle; f++) {
      const progress = f / framesPerCycle;
      const pose = generateSyntheticPoseFrame(
        preset,
        progress,
        timestampMs - 1000
      );
      const pkt = tracker.processDetection({
        frameId: 100 + c * framesPerCycle + f,
        timestampMs,
        poses2D: [pose],
        posesWorld: [pose],
        fps: 30,
        inferenceLatencyMs: 8,
        openCvLatencyMs: 1,
        delegate: "SIMULATOR",
        processingWidth: 640,
        processingHeight: 360,
      });
      lastSnapshot = stateMachine.processFrame(pkt);
      timestampMs += 35;
    }
  }

  return lastSnapshot!;
}

describe("Automatic 10-Category Classification & Rep Counting State Machine", () => {
  const categoryCases: Array<{
    preset: SimulationPreset;
    expectedCategory: PushUpCategorySlug;
  }> = [
    { preset: "standard_clean", expectedCategory: "standard" },
    { preset: "wide_clean", expectedCategory: "wide" },
    { preset: "close_clean", expectedCategory: "narrow" },
    { preset: "diamond_clean", expectedCategory: "diamond" },
    { preset: "incline_clean", expectedCategory: "incline" },
    { preset: "decline_clean", expectedCategory: "decline" },
    { preset: "knee_clean", expectedCategory: "knee" },
    { preset: "archer_clean", expectedCategory: "archer" },
    { preset: "pike_clean", expectedCategory: "pike" },
    { preset: "explosive_clean", expectedCategory: "explosive" },
  ];

  it.each(categoryCases)(
    "automatically detects $expectedCategory and verifies clean repetitions without manual selection",
    ({ preset, expectedCategory }) => {
      const result = runSyntheticSequence(preset, 2, 54);
      expect(result.verifiedCount).toBeGreaterThanOrEqual(2);
      expect(result.rejectedCount).toBe(0);
      expect(result.activeCategory).toBe(expectedCategory);
      expect(result.lastRepEvent?.isValid).toBe(true);
    }
  );

  it("rejects hip-sag reps and keeps official verified count at zero", () => {
    const result = runSyntheticSequence("fault_hip_sag", 2, 54);
    expect(result.verifiedCount).toBe(0);
    expect(result.rejectedCount).toBeGreaterThanOrEqual(1);
    expect(result.lastRepEvent?.isValid).toBe(false);
    expect(result.lastRepEvent?.correctiveTip).toContain("hips aligned");
  });

  it("rejects shallow half-reps with insufficient depth cue", () => {
    const result = runSyntheticSequence("fault_shallow", 2, 54);
    expect(result.verifiedCount).toBe(0);
    expect(result.rejectedCount).toBeGreaterThanOrEqual(1);
    expect(result.lastRepEvent?.rejectionReason).toBe("insufficient_depth");
    expect(result.lastRepEvent?.correctiveTip).toMatch(/Lower.*chest/i);
  });

  it("rejects incomplete top lockout reps", () => {
    const result = runSyntheticSequence("fault_no_lockout", 2, 54);
    expect(result.verifiedCount).toBe(0);
    expect(result.rejectedCount).toBeGreaterThanOrEqual(1);
  });

  it("enters UNCERTAIN_TRACKING when landmarks suffer prolonged occlusion instead of falsely counting", () => {
    const tracker = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const stateMachine = new PushUpRepStateMachine();

    let ts = 1000;
    for (let i = 0; i < 20; i++) {
      const pose = generateSyntheticPoseFrame("standard_clean", 0.3, ts);
      for (const idx of [
        POSE_LANDMARK.LEFT_SHOULDER,
        POSE_LANDMARK.LEFT_ELBOW,
        POSE_LANDMARK.LEFT_WRIST,
        POSE_LANDMARK.RIGHT_ELBOW,
        POSE_LANDMARK.RIGHT_WRIST,
      ]) {
        pose[idx].visibility = 0.1;
        pose[idx].presence = 0.1;
      }
      const pkt = tracker.processDetection({
        frameId: i + 1,
        timestampMs: ts,
        poses2D: [pose],
        posesWorld: [pose],
        fps: 30,
        inferenceLatencyMs: 8,
        openCvLatencyMs: 1,
        delegate: "SIMULATOR",
        processingWidth: 640,
        processingHeight: 360,
      });
      const snap = stateMachine.processFrame(pkt);
      ts += 40;
      if (i > 12) {
        expect(snap.phase).toBe("UNCERTAIN_TRACKING");
        expect(snap.isUncertain).toBe(true);
        expect(snap.verifiedCount).toBe(0);
        expect(snap.rejectedCount).toBe(0);
      }
    }
  });

  it("surfaces uncertain category when pure side profile obscures hand width", () => {
    const tracker = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const stateMachine = new PushUpRepStateMachine();

    const sidePose = generateSyntheticPoseFrame("standard_clean", 0);
    // Collapse shoulder X span to pure 90-deg side view while keeping floor plank y
    sidePose[POSE_LANDMARK.LEFT_SHOULDER].x = 0.33;
    sidePose[POSE_LANDMARK.RIGHT_SHOULDER].x = 0.335;

    let snap = null;
    for (let i = 0; i < 12; i++) {
      const pkt = tracker.processDetection({
        frameId: i + 1,
        timestampMs: 1000 + i * 33,
        poses2D: [sidePose],
        posesWorld: [sidePose],
        fps: 30,
        inferenceLatencyMs: 8,
        openCvLatencyMs: 1,
        delegate: "SIMULATOR",
        processingWidth: 640,
        processingHeight: 360,
      });
      snap = stateMachine.processFrame(pkt);
    }

    expect(snap?.classification.category).toBe("uncertain");
    expect(snap?.classification.cameraGuidance).toContain("45°");
  });

  it("counts front-facing floor push-ups (~116 deg elbow depth, compressed world Z, hidden ankles) as standard and never misclassifies incline", () => {
    const tracker = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const stateMachine = new PushUpRepStateMachine();

    const makeFrontFloorPose = (depth: number) => {
      const base = generateSyntheticPoseFrame("standard_clean", 0);
      const shoulderY = 0.42 + depth * 0.10;
      const hipY = shoulderY + 0.05;
      const leftElbowX = 0.365 - depth * 0.045;
      const rightElbowX = 0.635 + depth * 0.045;

      // Wide left-to-right shoulder span puts camera estimator cleanly in "front" view
      base[POSE_LANDMARK.NOSE] = { x: 0.5, y: shoulderY - 0.05, z: -0.24, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.LEFT_SHOULDER] = { x: 0.38, y: shoulderY, z: -0.2, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.RIGHT_SHOULDER] = { x: 0.62, y: shoulderY, z: -0.2, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.LEFT_ELBOW] = { x: leftElbowX, y: 0.54 + depth * 0.05, z: -0.2, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.RIGHT_ELBOW] = { x: rightElbowX, y: 0.54 + depth * 0.05, z: -0.2, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.LEFT_WRIST] = { x: 0.35, y: 0.66, z: -0.2, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.RIGHT_WRIST] = { x: 0.65, y: 0.66, z: -0.2, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.LEFT_HIP] = { x: 0.42, y: hipY, z: -0.14, visibility: 0.9, presence: 0.9 };
      base[POSE_LANDMARK.RIGHT_HIP] = { x: 0.58, y: hipY, z: -0.14, visibility: 0.9, presence: 0.9 };
      base[POSE_LANDMARK.LEFT_KNEE] = { x: 0.43, y: hipY + 0.03, z: -0.09, visibility: 0.25, presence: 0.25 };
      base[POSE_LANDMARK.RIGHT_KNEE] = { x: 0.57, y: hipY + 0.03, z: -0.09, visibility: 0.25, presence: 0.25 };
      // Ankles occluded behind torso in front floor view
      base[POSE_LANDMARK.LEFT_ANKLE] = { x: 0.44, y: hipY + 0.04, z: -0.05, visibility: 0.12, presence: 0.12 };
      base[POSE_LANDMARK.RIGHT_ANKLE] = { x: 0.56, y: hipY + 0.04, z: -0.05, visibility: 0.12, presence: 0.12 };
      return base;
    };

    let timestampMs = 1000;
    let snap = null;

    // Stabilize at top lockout
    for (let i = 0; i < 12; i++) {
      const pose = makeFrontFloorPose(0);
      const pkt = tracker.processDetection({
        frameId: i + 1,
        timestampMs,
        poses2D: [pose],
        posesWorld: [pose],
        fps: 30,
        inferenceLatencyMs: 12,
        openCvLatencyMs: 2,
        delegate: "GPU",
        processingWidth: 640,
        processingHeight: 480,
      });
      snap = stateMachine.processFrame(pkt);
      timestampMs += 35;
    }

    // Perform 2 front-view push-up cycles
    for (let rep = 0; rep < 2; rep++) {
      for (let f = 0; f <= 48; f++) {
        const depth = 0.5 - 0.5 * Math.cos((f / 48) * Math.PI * 2);
        const pose = makeFrontFloorPose(depth);
        const pkt = tracker.processDetection({
          frameId: 50 + rep * 50 + f,
          timestampMs,
          poses2D: [pose],
          posesWorld: [pose],
          fps: 30,
          inferenceLatencyMs: 12,
          openCvLatencyMs: 2,
          delegate: "GPU",
          processingWidth: 640,
          processingHeight: 480,
        });
        snap = stateMachine.processFrame(pkt);
        timestampMs += 35;
      }
    }

    expect(snap?.activeCategory).toBe("standard");
    expect(snap?.verifiedCount).toBe(2);
    expect(snap?.rejectedCount).toBe(0);
  });

  it("ignores upright standing and walking toward the camera without triggering explosive push-ups", () => {
    const tracker = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const stateMachine = new PushUpRepStateMachine();
    let timestampMs = 2000;
    let snap = null;

    for (let i = 0; i < 30; i++) {
      const base = generateSyntheticPoseFrame("standard_clean", 0);
      // Upright stance: head/shoulders near top, hips below shoulders, ankles at bottom, arms moving rapidly
      const walkSwing = Math.sin(i * 0.45) * 0.08;
      base[POSE_LANDMARK.LEFT_SHOULDER] = { x: 0.40, y: 0.25, z: -0.1, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.RIGHT_SHOULDER] = { x: 0.60, y: 0.25, z: -0.1, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.LEFT_ELBOW] = { x: 0.37, y: 0.40, z: -0.1, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.RIGHT_ELBOW] = { x: 0.63, y: 0.40, z: -0.1, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.LEFT_WRIST] = { x: 0.36, y: 0.52 + walkSwing, z: -0.15, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.RIGHT_WRIST] = { x: 0.64, y: 0.52 - walkSwing, z: -0.15, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.LEFT_HIP] = { x: 0.43, y: 0.56, z: -0.1, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.RIGHT_HIP] = { x: 0.57, y: 0.56, z: -0.1, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.LEFT_KNEE] = { x: 0.43, y: 0.74, z: -0.1, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.RIGHT_KNEE] = { x: 0.57, y: 0.74, z: -0.1, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.LEFT_ANKLE] = { x: 0.43, y: 0.90, z: -0.1, visibility: 0.99, presence: 0.99 };
      base[POSE_LANDMARK.RIGHT_ANKLE] = { x: 0.57, y: 0.90, z: -0.1, visibility: 0.99, presence: 0.99 };

      const pkt = tracker.processDetection({
        frameId: i + 1,
        timestampMs,
        poses2D: [base],
        posesWorld: [base],
        fps: 30,
        inferenceLatencyMs: 10,
        openCvLatencyMs: 1,
        delegate: "GPU",
        processingWidth: 640,
        processingHeight: 480,
      });
      snap = stateMachine.processFrame(pkt);
      timestampMs += 35;
    }

    expect(snap?.activeCategory).not.toBe("explosive");
    expect(snap?.verifiedCount).toBe(0);
    expect(snap?.rejectedCount).toBe(0);
  });

  it("keeps sticky rejection banner visible across subsequent lockout frames after a shallow rep", () => {
    const tracker = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const stateMachine = new PushUpRepStateMachine();
    let timestampMs = 1000;

    // 10 lockout frames + 1 shallow cycle
    for (let i = 0; i < 10; i++) {
      const pose = generateSyntheticPoseFrame("fault_shallow", 0);
      const pkt = tracker.processDetection({
        frameId: i + 1,
        timestampMs,
        poses2D: [pose],
        posesWorld: [pose],
        fps: 30,
        inferenceLatencyMs: 8,
        openCvLatencyMs: 1,
        delegate: "SIMULATOR",
        processingWidth: 640,
        processingHeight: 360,
      });
      stateMachine.processFrame(pkt);
      timestampMs += 35;
    }

    for (let f = 0; f <= 54; f++) {
      const pose = generateSyntheticPoseFrame("fault_shallow", f / 54);
      const pkt = tracker.processDetection({
        frameId: 20 + f,
        timestampMs,
        poses2D: [pose],
        posesWorld: [pose],
        fps: 30,
        inferenceLatencyMs: 8,
        openCvLatencyMs: 1,
        delegate: "SIMULATOR",
        processingWidth: 640,
        processingHeight: 360,
      });
      stateMachine.processFrame(pkt);
      timestampMs += 35;
    }

    // Hold at top lockout for 10 more frames (~350ms < 2800ms sticky window)
    let holdSnap = null;
    for (let k = 0; k < 10; k++) {
      const pose = generateSyntheticPoseFrame("fault_shallow", 0);
      const pkt = tracker.processDetection({
        frameId: 100 + k,
        timestampMs,
        poses2D: [pose],
        posesWorld: [pose],
        fps: 30,
        inferenceLatencyMs: 8,
        openCvLatencyMs: 1,
        delegate: "SIMULATOR",
        processingWidth: 640,
        processingHeight: 360,
      });
      holdSnap = stateMachine.processFrame(pkt);
      timestampMs += 35;
    }

    expect(holdSnap?.phase).toBe("STARTING_POSITION");
    expect(holdSnap?.statusBanner).toContain("Rep not counted");
  });

  it("allows minor plank softness (~148 deg above 138 deg sag floor) to verify instead of falsely rejecting", () => {
    const tracker = new PoseTrackContinuityManager(DEFAULT_TRACKING_CONFIG);
    const stateMachine = new PushUpRepStateMachine();
    let timestampMs = 1000;
    let snap = null;

    const makeMildSagPose = (progress: number) => {
      const pose = generateSyntheticPoseFrame("standard_clean", progress);
      const wave = progress === 0 ? 0.4 : 0.4 + 0.6 * Math.sin(progress * Math.PI);
      const mildOffset = 0.042 * wave;
      pose[POSE_LANDMARK.LEFT_HIP].y += mildOffset;
      pose[POSE_LANDMARK.RIGHT_HIP].y += mildOffset;
      return pose;
    };

    for (let i = 0; i < 12; i++) {
      const pose = makeMildSagPose(0);
      const pkt = tracker.processDetection({
        frameId: i + 1,
        timestampMs,
        poses2D: [pose],
        posesWorld: [pose],
        fps: 30,
        inferenceLatencyMs: 8,
        openCvLatencyMs: 1,
        delegate: "SIMULATOR",
        processingWidth: 640,
        processingHeight: 360,
      });
      snap = stateMachine.processFrame(pkt);
      timestampMs += 35;
    }

    for (let f = 0; f <= 54; f++) {
      const pose = makeMildSagPose(f / 54);
      const pkt = tracker.processDetection({
        frameId: 30 + f,
        timestampMs,
        poses2D: [pose],
        posesWorld: [pose],
        fps: 30,
        inferenceLatencyMs: 8,
        openCvLatencyMs: 1,
        delegate: "SIMULATOR",
        processingWidth: 640,
        processingHeight: 360,
      });
      snap = stateMachine.processFrame(pkt);
      timestampMs += 35;
    }

    expect(snap?.verifiedCount).toBe(1);
    expect(snap?.rejectedCount).toBe(0);
    expect(snap?.lastRepEvent?.isValid).toBe(true);
  });
});
