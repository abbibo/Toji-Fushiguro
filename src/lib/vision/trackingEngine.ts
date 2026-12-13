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
  FramingStatus,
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

const LEFT_CHAIN_JOINTS = [
  POSE_LANDMARK.LEFT_SHOULDER,
  POSE_LANDMARK.LEFT_ELBOW,
  POSE_LANDMARK.LEFT_WRIST,
  POSE_LANDMARK.LEFT_HIP,
];

const RIGHT_CHAIN_JOINTS = [
  POSE_LANDMARK.RIGHT_SHOULDER,
  POSE_LANDMARK.RIGHT_ELBOW,
  POSE_LANDMARK.RIGHT_WRIST,
  POSE_LANDMARK.RIGHT_HIP,
];

const ALL_BODY_BOX_JOINTS = [
  POSE_LANDMARK.NOSE,
  POSE_LANDMARK.LEFT_SHOULDER,
  POSE_LANDMARK.RIGHT_SHOULDER,
  POSE_LANDMARK.LEFT_WRIST,
  POSE_LANDMARK.RIGHT_WRIST,
  POSE_LANDMARK.LEFT_HIP,
  POSE_LANDMARK.RIGHT_HIP,
  POSE_LANDMARK.LEFT_KNEE,
  POSE_LANDMARK.RIGHT_KNEE,
  POSE_LANDMARK.LEFT_ANKLE,
  POSE_LANDMARK.RIGHT_ANKLE,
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

function evaluateFramingBounds(
  landmarks: ReadonlyArray<LandmarkPoint>,
  visibilityThreshold: number
): { status: FramingStatus; guidance: string | null } {
  const visiblePoints = ALL_BODY_BOX_JOINTS.map((idx) => landmarks[idx]).filter(
    (lm): lm is LandmarkPoint => Boolean(lm && lm.visibility >= visibilityThreshold)
  );

  if (visiblePoints.length < 4) {
    return {
      status: "edge_clipped",
      guidance: "Step back slightly so your full body from wrists to ankles stays inside the frame.",
    };
  }

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const pt of visiblePoints) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const widthSpan = maxX - minX;
  const heightSpan = maxY - minY;
  const majorSpan = Math.max(widthSpan, heightSpan);

  if (minX < 0.02 || maxX > 0.98 || minY < 0.02 || maxY > 0.98) {
    return {
      status: "edge_clipped",
      guidance: "Part of your body is touching the frame edge — shift back 1–2 feet.",
    };
  }
  if (majorSpan > 0.88) {
    return {
      status: "too_close",
      guidance: "Camera is too close — move back slightly for full-body clearance.",
    };
  }
  if (majorSpan < 0.22) {
    return {
      status: "too_far",
      guidance: "Move closer (1.8–2.5 m) so joints are clearly resolved.",
    };
  }

  return { status: "optimal", guidance: null };
}

/**
 * Maintains person track continuity across consecutive video frames, performs
 * adaptive landmark smoothing + occlusion grace handling, and emits standardized
 * `TrackingFramePacket` objects decoupled from UI rendering.
 */
export class PoseTrackContinuityManager {
  private readonly smoother2D = new PoseLandmarkSmoother(33, 1.6, 0.08);
  private readonly smootherWorld = new PoseLandmarkSmoother(33, 1.6, 0.06);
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

    this.tracks = this.tracks.filter((t) => timestampMs - t.lastSeenMs <= 1800);

    const assignments: Array<{ poseIndex: number; trackId: string; dist: number }> = [];
    for (let i = 0; i < poses.length; i++) {
      const centroid = computeTorsoCentroid(poses[i]);
      let bestTrack: TrackSlot | null = null;
      let bestDist = Infinity;

      for (const slot of this.tracks) {
        const d = distance2D(centroid, slot.centroid);
        if (d < 0.28 && d < bestDist) {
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

    if (this.primaryTrackId) {
      const existing = assignments.find((a) => a.trackId === this.primaryTrackId);
      if (existing) {
        return { index: existing.poseIndex, trackId: existing.trackId };
      }
    }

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
    modelComplexity?: "lite" | "full";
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
      modelComplexity = this.config.modelComplexity,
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
        framingStatus: "no_person",
        framingGuidance: "Step into the camera frame so your full body is visible.",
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
          shoulderToWristDeltaY: null,
          isPushUpStance: false,
          chestDepthRatio: 0,
          estimatedCameraView: "unknown",
          dominantSide: "both",
        },
        telemetry: {
          fps,
          inferenceLatencyMs,
          openCvLatencyMs,
          delegate,
          modelComplexity,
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

    const visThresh = this.config.jointVisibilityThreshold;
    const leftChainVis = LEFT_CHAIN_JOINTS.map((i) => landmarks[i]?.visibility ?? 0);
    const rightChainVis = RIGHT_CHAIN_JOINTS.map((i) => landmarks[i]?.visibility ?? 0);

    const leftChainCount = leftChainVis.filter((v) => v >= visThresh).length;
    const rightChainCount = rightChainVis.filter((v) => v >= visThresh).length;
    const dominantChainAvg = Math.max(
      leftChainVis.reduce((a, b) => a + b, 0) / leftChainVis.length,
      rightChainVis.reduce((a, b) => a + b, 0) / rightChainVis.length
    );
    const hasDominantChain = leftChainCount >= 3 || rightChainCount >= 3;

    const metrics = computeMovementMetrics(
      landmarks,
      worldLandmarks,
      timestampMs,
      this.kinematicsCtx
    );

    const framing = evaluateFramingBounds(landmarks, visThresh);

    let trackingStatus: TrackingStatus = "tracking";
    const hasAtLeastOneArm =
      metrics.leftElbowAngleDeg !== null || metrics.rightElbowAngleDeg !== null;

    if (!hasAtLeastOneArm || !hasDominantChain) {
      if (this.occlusionStartedMs === null) {
        this.occlusionStartedMs = timestampMs;
      }
      trackingStatus =
        timestampMs - this.occlusionStartedMs > this.config.occlusionGraceMs
          ? "low_confidence"
          : "partial_occlusion";
    } else if (dominantChainAvg < 0.42) {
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
      framingStatus: framing.status,
      framingGuidance: framing.guidance,
      confidenceScore: Math.max(0, Math.min(1, dominantChainAvg)),
      landmarks,
      worldLandmarks,
      environment,
      metrics,
      telemetry: {
        fps,
        inferenceLatencyMs,
        openCvLatencyMs,
        delegate,
        modelComplexity,
        processingWidth,
        processingHeight,
      },
    };
  }
}
