import {
  computeMovementMetrics,
  createKinematicsContext,
  distance2D,
} from "./kinematics";
import { PoseLandmarkSmoother } from "./oneEuroFilter";
import { DEFAULT_ENV_DIAGNOSTICS } from "./openCvDiagnostics";
import {
  DelegateMode,
  EnvironmentDiagnostics,
  LandmarkPoint,
  POSE_LANDMARK,
  RawLandmarkInput,
  TrackingEngineConfig,
  TrackingFramePacket,
  TrackingStatus,
} from "./types";

interface TrackSlot {
  id: string;
  centroid: { x: number; y: number };
  lastSeenMs: number;
}

const CRITICAL_PUSHUP_JOINTS = [
  POSE_LANDMARK.LEFT_SHOULDER,
  POSE_LANDMARK.RIGHT_SHOULDER,
  POSE_LANDMARK.LEFT_ELBOW,
  POSE_LANDMARK.RIGHT_ELBOW,
  POSE_LANDMARK.LEFT_WRIST,
  POSE_LANDMARK.RIGHT_WRIST,
  POSE_LANDMARK.LEFT_HIP,
  POSE_LANDMARK.RIGHT_HIP,
];

function computeTorsoCentroid(landmarks: ReadonlyArray<RawLandmarkInput>): {
  x: number;
  y: number;
} {
  const indices = [
    POSE_LANDMARK.LEFT_SHOULDER,
    POSE_LANDMARK.RIGHT_SHOULDER,
    POSE_LANDMARK.LEFT_HIP,
    POSE_LANDMARK.RIGHT_HIP,
  ];
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (const idx of indices) {
    const lm = landmarks[idx];
    if (lm) {
      sx += lm.x;
      sy += lm.y;
      count++;
    }
  }
  if (count === 0) return { x: 0.5, y: 0.5 };
  return { x: sx / count, y: sy / count };
}

/**
 * Maintains person track continuity across consecutive video frames, performs
 * adaptive landmark smoothing + occlusion grace handling, and emits standardized
 * `TrackingFramePacket` objects decoupled from UI rendering.
 */
export class PoseTrackContinuityManager {
  private readonly smoother2D = new PoseLandmarkSmoother(33, 1.4, 0.08);
  private readonly smootherWorld = new PoseLandmarkSmoother(33, 1.4, 0.06);
  private kinematicsCtx = createKinematicsContext();
  private tracks: TrackSlot[] = [];
  private primaryTrackId: string | null = null;
  private nextTrackSeq = 1;
  private lastPrimarySeenMs: number | null = null;
  private occlusionStartedMs: number | null = null;

  constructor(private config: TrackingEngineConfig) {}

  public updateConfig(patch: Partial<TrackingEngineConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  public reset(): void {
    this.smoother2D.reset();
    this.smootherWorld.reset();
    this.kinematicsCtx = createKinematicsContext();
    this.tracks = [];
    this.primaryTrackId = null;
    this.lastPrimarySeenMs = null;
    this.occlusionStartedMs = null;
  }

  private selectPrimaryPoseIndex(
    poses: ReadonlyArray<ReadonlyArray<RawLandmarkInput>>,
    timestampMs: number
  ): { index: number; trackId: string } | null {
    if (poses.length === 0) return null;

    // Expire stale tracks (> 1.8s absent)
    this.tracks = this.tracks.filter((t) => timestampMs - t.lastSeenMs <= 1800);

    const assignments: Array<{ poseIndex: number; trackId: string; dist: number }> = [];
    for (let i = 0; i < poses.length; i++) {
      const centroid = computeTorsoCentroid(poses[i]);
      let bestTrack: TrackSlot | null = null;
      let bestDist = Infinity;

      for (const slot of this.tracks) {
        const d = distance2D(centroid, slot.centroid);
        if (d < 0.25 && d < bestDist) {
          bestDist = d;
          bestTrack = slot;
        }
      }

      if (bestTrack) {
        bestTrack.centroid = centroid;
        bestTrack.lastSeenMs = timestampMs;
        assignments.push({ poseIndex: i, trackId: bestTrack.id, dist: bestDist });
      } else {
        const id = `athlete-${this.nextTrackSeq++}`;
        this.tracks.push({ id, centroid, lastSeenMs: timestampMs });
        assignments.push({ poseIndex: i, trackId: id, dist: 0 });
      }
    }

    // Prefer keeping the locked primaryTrackId if still present
    if (this.primaryTrackId) {
      const existing = assignments.find((a) => a.trackId === this.primaryTrackId);
      if (existing) {
        return { index: existing.poseIndex, trackId: existing.trackId };
      }
    }

    // Otherwise lock onto the person closest to center or most prominent
    const chosen = assignments[0];
    this.primaryTrackId = chosen.trackId;
    return { index: chosen.poseIndex, trackId: chosen.trackId };
  }

  public processDetection(params: {
    frameId: number;
    timestampMs: number;
    poses2D: ReadonlyArray<ReadonlyArray<RawLandmarkInput>>;
    posesWorld: ReadonlyArray<ReadonlyArray<RawLandmarkInput>>;
    environment?: EnvironmentDiagnostics;
    fps: number;
    inferenceLatencyMs: number;
    openCvLatencyMs: number;
    delegate: DelegateMode;
    processingWidth: number;
    processingHeight: number;
  }): TrackingFramePacket {
    const {
      frameId,
      timestampMs,
      poses2D,
      posesWorld,
      environment = DEFAULT_ENV_DIAGNOSTICS,
      fps,
      inferenceLatencyMs,
      openCvLatencyMs,
      delegate,
      processingWidth,
      processingHeight,
    } = params;

    const selected = this.selectPrimaryPoseIndex(poses2D, timestampMs);

    if (!selected) {
      if (
        this.lastPrimarySeenMs !== null &&
        timestampMs - this.lastPrimarySeenMs > 1800
      ) {
        this.reset();
      }

      return {
        frameId,
        timestampMs,
        trackId: null,
        detectedPersonCount: 0,
        trackingStatus: "no_person",
        confidenceScore: 0,
        landmarks: [],
        worldLandmarks: [],
        environment,
        metrics: {
          leftElbowAngleDeg: null,
          rightElbowAngleDeg: null,
          activeElbowAngleDeg: null,
          bodyAlignmentAngleDeg: null,
          kneeAngleDeg: null,
          shoulderFlareDeg: null,
          torsoPitchDeg: null,
          handToShoulderWidthRatio: null,
          wristVerticalOffsetNorm: null,
          asymmetryIndex: null,
          shoulderVerticalVelocity: 0,
          wristVerticalVelocity: 0,
          hipToShoulderDeltaY: null,
          ankleToShoulderDeltaY: null,
          chestDepthRatio: 0,
          estimatedCameraView: "unknown",
          dominantSide: "both",
        },
        telemetry: {
          fps,
          inferenceLatencyMs,
          openCvLatencyMs,
          delegate,
          processingWidth,
          processingHeight,
        },
      };
    }

    this.lastPrimarySeenMs = timestampMs;
    const raw2D = poses2D[selected.index] ?? [];
    const rawWorld = posesWorld[selected.index] ?? raw2D;

    const landmarks: LandmarkPoint[] = this.smoother2D.smooth(
      raw2D,
      timestampMs,
      this.config.jointVisibilityThreshold,
      this.config.occlusionGraceMs
    );
    const worldLandmarks: LandmarkPoint[] = this.smootherWorld.smooth(
      rawWorld,
      timestampMs,
      this.config.jointVisibilityThreshold,
      this.config.occlusionGraceMs
    );

    const criticalVisibilities = CRITICAL_PUSHUP_JOINTS.map(
      (idx) => landmarks[idx]?.visibility ?? 0
    );
    const avgCriticalVis =
      criticalVisibilities.reduce((a, b) => a + b, 0) /
      criticalVisibilities.length;
    const visibleCriticalCount = criticalVisibilities.filter(
      (v) => v >= this.config.jointVisibilityThreshold
    ).length;

    const interpolatedCount = landmarks.filter((lm) => lm.isInterpolated).length;
    const metrics = computeMovementMetrics(
      landmarks,
      worldLandmarks,
      timestampMs,
      this.kinematicsCtx
    );

    let trackingStatus: TrackingStatus = "tracking";
    const hasAtLeastOneArm =
      metrics.leftElbowAngleDeg !== null || metrics.rightElbowAngleDeg !== null;

    if (!hasAtLeastOneArm || visibleCriticalCount < 4) {
      if (this.occlusionStartedMs === null) {
        this.occlusionStartedMs = timestampMs;
      }
      trackingStatus =
        timestampMs - this.occlusionStartedMs > this.config.occlusionGraceMs
          ? "low_confidence"
          : "partial_occlusion";
    } else if (interpolatedCount > 6 || avgCriticalVis < 0.55) {
      if (this.occlusionStartedMs === null) {
        this.occlusionStartedMs = timestampMs;
      }
      trackingStatus =
        timestampMs - this.occlusionStartedMs > this.config.occlusionGraceMs
          ? "partial_occlusion"
          : "ready";
    } else {
      this.occlusionStartedMs = null;
      trackingStatus =
        metrics.bodyAlignmentAngleDeg !== null ? "tracking" : "ready";
    }

    return {
      frameId,
      timestampMs,
      trackId: selected.trackId,
      detectedPersonCount: poses2D.length,
      trackingStatus,
      confidenceScore: Math.max(0, Math.min(1, avgCriticalVis)),
      landmarks,
      worldLandmarks,
      environment,
      metrics,
      telemetry: {
        fps,
        inferenceLatencyMs,
        openCvLatencyMs,
        delegate,
        processingWidth,
        processingHeight,
      },
    };
  }
}
