import { JointHealth } from "../vision/overlayRenderer";
import { POSE_LANDMARK, TrackingFramePacket } from "../vision/types";
import { getCategorySpec, PushUpCategorySlug } from "./categories";

export type ViolationSeverity = "warning" | "rejection";

export interface FormViolation {
  code:
    | "hip_sag"
    | "hip_pike"
    | "elbow_flare"
    | "wrist_alignment"
    | "insufficient_depth"
    | "incomplete_lockout";
  severity: ViolationSeverity;
  message: string;
  affectedJoints: number[];
  penalty: number;
}

export interface FrameFormEvaluation {
  qualityScore: number; // 0..100
  violations: FormViolation[];
  primaryCue: string | null;
  jointHealth: Record<number, JointHealth>;
  hasRejectionFault: boolean;
}

/**
 * Evaluates a single frame of smoothed pose metrics against the active push-up
 * category's configurable biomechanical thresholds.
 */
export function evaluatePushUpForm(
  packet: TrackingFramePacket,
  categorySlug: PushUpCategorySlug,
  repPhase: string
): FrameFormEvaluation {
  const spec = getCategorySpec(categorySlug);
  const rules = spec.rules;
  const m = packet.metrics;
  const violations: FormViolation[] = [];
  const jointHealth: Record<number, JointHealth> = {};

  const setJoint = (joints: number[], level: JointHealth) => {
    for (const j of joints) {
      const prev = jointHealth[j];
      if (prev === "error") continue;
      if (prev === "warn" && level === "ok") continue;
      jointHealth[j] = level;
    }
  };

  // 1. Body alignment check (Hip sag vs Hip pike)
  if (m.bodyAlignmentAngleDeg !== null) {
    const hipJoints = [POSE_LANDMARK.LEFT_HIP, POSE_LANDMARK.RIGHT_HIP];

    if (!rules.allowElevatedHips) {
      // Check hip sag (hips dropping below shoulder-ankle line -> hipY > interpolated line)
      const ls = packet.landmarks[POSE_LANDMARK.LEFT_SHOULDER];
      const rs = packet.landmarks[POSE_LANDMARK.RIGHT_SHOULDER];
      const lh = packet.landmarks[POSE_LANDMARK.LEFT_HIP];
      const rh = packet.landmarks[POSE_LANDMARK.RIGHT_HIP];
      const la = packet.landmarks[POSE_LANDMARK.LEFT_ANKLE];
      const ra = packet.landmarks[POSE_LANDMARK.RIGHT_ANKLE];

      let hipsDroppingBelowLine = false;
      if (ls && rs && lh && rh && la && ra) {
        const sY = (ls.y + rs.y) / 2;
        const hY = (lh.y + rh.y) / 2;
        const aY = (la.y + ra.y) / 2;
        const expectedMidY = (sY + aY) / 2;
        hipsDroppingBelowLine = hY > expectedMidY + 0.025;
      }

      if (m.bodyAlignmentAngleDeg < rules.minPlankAlignmentDeg) {
        const isSag = hipsDroppingBelowLine;
        violations.push({
          code: isSag ? "hip_sag" : "hip_pike",
          severity: "rejection",
          message: isSag
            ? "Keep your hips aligned with your shoulders."
            : "Maintain a straight body position.",
          affectedJoints: hipJoints,
          penalty: 28,
        });
        setJoint(hipJoints, "error");
      } else if (m.bodyAlignmentAngleDeg < rules.warnPlankAlignmentDeg) {
        violations.push({
          code: hipsDroppingBelowLine ? "hip_sag" : "hip_pike",
          severity: "warning",
          message: hipsDroppingBelowLine
            ? "Keep your hips aligned with your shoulders."
            : "Maintain a straight body position.",
          affectedJoints: hipJoints,
          penalty: 12,
        });
        setJoint(hipJoints, "warn");
      } else {
        setJoint(hipJoints, "ok");
      }
    } else {
      // Pike push-up allows inverted-V hip elevation; check it doesn't collapse flat
      if (m.bodyAlignmentAngleDeg > rules.maxPlankAlignmentDeg) {
        violations.push({
          code: "hip_pike",
          severity: "warning",
          message: "Keep your hips elevated in a strong inverted V.",
          affectedJoints: hipJoints,
          penalty: 14,
        });
        setJoint(hipJoints, "warn");
      }
    }
  }

  // 2. Shoulder abduction / Elbow flare check
  if (
    m.shoulderFlareDeg !== null &&
    m.shoulderFlareDeg > rules.maxShoulderFlareDeg
  ) {
    const elbowJoints = [
      POSE_LANDMARK.LEFT_ELBOW,
      POSE_LANDMARK.RIGHT_ELBOW,
      POSE_LANDMARK.LEFT_SHOULDER,
      POSE_LANDMARK.RIGHT_SHOULDER,
    ];
    violations.push({
      code: "elbow_flare",
      severity: "warning",
      message: "Your elbows are flaring too much.",
      affectedJoints: elbowJoints,
      penalty: 15,
    });
    setJoint(elbowJoints, "warn");
  }

  // 3. Wrist under shoulder alignment check (during starting / bottom plank)
  if (
    categorySlug !== "wide" &&
    categorySlug !== "archer" &&
    m.estimatedCameraView !== "side"
  ) {
    const ls = packet.landmarks[POSE_LANDMARK.LEFT_SHOULDER];
    const rs = packet.landmarks[POSE_LANDMARK.RIGHT_SHOULDER];
    const lw = packet.landmarks[POSE_LANDMARK.LEFT_WRIST];
    const rw = packet.landmarks[POSE_LANDMARK.RIGHT_WRIST];
    if (ls && rs && lw && rw && ls.visibility > 0.5 && lw.visibility > 0.5) {
      const wristMidX = (lw.x + rw.x) / 2;
      const shoulderMidX = (ls.x + rs.x) / 2;
      if (Math.abs(wristMidX - shoulderMidX) > rules.maxWristDriftNorm) {
        const wristJoints = [POSE_LANDMARK.LEFT_WRIST, POSE_LANDMARK.RIGHT_WRIST];
        violations.push({
          code: "wrist_alignment",
          severity: "warning",
          message: "Keep your wrists aligned beneath your shoulders.",
          affectedJoints: wristJoints,
          penalty: 10,
        });
        setJoint(wristJoints, "warn");
      }
    }
  }

  // 4. Phase-contextual elbow feedback (depth cues as gentle warnings)
  const effectiveBottomThreshold =
    rules.bottomMaxElbowAngleDeg +
    (m.estimatedCameraView === "front" ? 6 : 0);
  if (
    repPhase === "BOTTOM_POSITION" &&
    m.activeElbowAngleDeg !== null &&
    m.activeElbowAngleDeg > effectiveBottomThreshold
  ) {
    const elbowJoints = [POSE_LANDMARK.LEFT_ELBOW, POSE_LANDMARK.RIGHT_ELBOW];
    violations.push({
      code: "insufficient_depth",
      severity: "warning",
      message: "Lower your chest slightly further.",
      affectedJoints: elbowJoints,
      penalty: 12,
    });
    setJoint(elbowJoints, "warn");
  }

  // Keep mild posture cues subtle; penalize mildly so natural variance doesn't break valid counts
  const totalPenalty = violations.reduce((sum, v) => sum + v.penalty, 0);
  const qualityScore = Math.max(0, Math.min(100, Math.round(100 - totalPenalty)));
  const hasRejectionFault = violations.some((v) => v.severity === "rejection");

  // Prioritize rejection faults first for HUD cue
  const sorted = [...violations].sort((a, b) =>
    a.severity === b.severity ? b.penalty - a.penalty : a.severity === "rejection" ? -1 : 1
  );

  return {
    qualityScore,
    violations,
    primaryCue: sorted[0]?.message ?? null,
    jointHealth,
    hasRejectionFault,
  };
}
