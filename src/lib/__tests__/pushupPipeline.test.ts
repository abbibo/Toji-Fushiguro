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
    expect(result.lastRepEvent?.correctiveTip).toContain("Lower your chest further");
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
});
