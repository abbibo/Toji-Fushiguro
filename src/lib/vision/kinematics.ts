import {
  CameraViewEstimate,
  LandmarkPoint,
  MovementMetrics,
  POSE_LANDMARK,
} from "./types";

export interface Point2D {
  x: number;
  y: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function distance3D(a: Point3D, b: Point3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Computes interior angle (0..180 degrees) at vertex `b` formed by segments `ba` and `bc`.
 */
export function calculateAngle2D(a: Point2D, b: Point2D, c: Point2D): number | null {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const magBA = Math.hypot(bax, bay);
  const magBC = Math.hypot(bcx, bcy);
  if (magBA < 1e-6 || magBC < 1e-6) return null;

  const cosTheta = Math.max(
    -1,
    Math.min(1, (bax * bcx + bay * bcy) / (magBA * magBC))
  );
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

export function calculateAngle3D(a: Point3D, b: Point3D, c: Point3D): number | null {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const baz = a.z - b.z;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = c.z - b.z;
  const magBA = Math.hypot(bax, bay, baz);
  const magBC = Math.hypot(bcx, bcy, bcz);
  if (magBA < 1e-6 || magBC < 1e-6) return null;

  const cosTheta = Math.max(
    -1,
    Math.min(1, (bax * bcx + bay * bcy + baz * bcz) / (magBA * magBC))
  );
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

function isReliable(lm: LandmarkPoint | undefined, minVis = 0.42): lm is LandmarkPoint {
  return Boolean(lm && lm.visibility >= minVis);
}

function midpoint(a: LandmarkPoint, b: LandmarkPoint): Point3D {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
  };
}

/**
 * Estimates the camera perspective relative to the athlete's torso.
 * Crucial for honestly gating hand-width variations (Wide / Close / Diamond).
 */
export function estimateCameraView(
  landmarks: ReadonlyArray<LandmarkPoint>
): CameraViewEstimate {
  const ls = landmarks[POSE_LANDMARK.LEFT_SHOULDER];
  const rs = landmarks[POSE_LANDMARK.RIGHT_SHOULDER];
  const lh = landmarks[POSE_LANDMARK.LEFT_HIP];
  const rh = landmarks[POSE_LANDMARK.RIGHT_HIP];

  if (!isReliable(ls, 0.35) || !isReliable(rs, 0.35)) {
    return "unknown";
  }

  const shoulderSpan2D = distance2D(ls, rs);
  let torsoLen = 0.25;
  if (isReliable(lh, 0.35) && isReliable(rh, 0.35)) {
    const midShoulder = midpoint(ls, rs);
    const midHip = midpoint(lh, rh);
    torsoLen = Math.max(distance2D(midShoulder, midHip), 0.08);
  }

  const spanToTorsoRatio = shoulderSpan2D / torsoLen;
  if (spanToTorsoRatio < 0.28) return "side";
  if (spanToTorsoRatio < 0.65) return "angled_45";
  return "front";
}

export interface KinematicsContext {
  prevShoulderY: number | null;
  prevWristY: number | null;
  prevTimestampMs: number | null;
  prevElbowAngleDeg: number | null;
}

export function createKinematicsContext(): KinematicsContext {
  return {
    prevShoulderY: null,
    prevWristY: null,
    prevTimestampMs: null,
    prevElbowAngleDeg: null,
  };
}

/**
 * Computes biomechanical angles, ratios, and velocities from smoothed normalized
 * and 3D world landmarks. All measurements are pose-estimated coaching heuristics,
 * not clinical biomechanical telemetry.
 */
export function computeMovementMetrics(
  landmarks: ReadonlyArray<LandmarkPoint>,
  worldLandmarks: ReadonlyArray<LandmarkPoint>,
  timestampMs: number,
  ctx: KinematicsContext
): MovementMetrics {
  const ls = landmarks[POSE_LANDMARK.LEFT_SHOULDER];
  const rs = landmarks[POSE_LANDMARK.RIGHT_SHOULDER];
  const le = landmarks[POSE_LANDMARK.LEFT_ELBOW];
  const re = landmarks[POSE_LANDMARK.RIGHT_ELBOW];
  const lw = landmarks[POSE_LANDMARK.LEFT_WRIST];
  const rw = landmarks[POSE_LANDMARK.RIGHT_WRIST];
  const lh = landmarks[POSE_LANDMARK.LEFT_HIP];
  const rh = landmarks[POSE_LANDMARK.RIGHT_HIP];
  const lk = landmarks[POSE_LANDMARK.LEFT_KNEE];
  const rk = landmarks[POSE_LANDMARK.RIGHT_KNEE];
  const la = landmarks[POSE_LANDMARK.LEFT_ANKLE];
  const ra = landmarks[POSE_LANDMARK.RIGHT_ANKLE];

  // Prefer 3D world landmarks for elbow flexion when both joints exist cleanly,
  // falling back to 2D image landmarks for crisp responsiveness.
  const wls = worldLandmarks[POSE_LANDMARK.LEFT_SHOULDER];
  const wrs = worldLandmarks[POSE_LANDMARK.RIGHT_SHOULDER];
  const wle = worldLandmarks[POSE_LANDMARK.LEFT_ELBOW];
  const wre = worldLandmarks[POSE_LANDMARK.RIGHT_ELBOW];
  const wlw = worldLandmarks[POSE_LANDMARK.LEFT_WRIST];
  const wrw = worldLandmarks[POSE_LANDMARK.RIGHT_WRIST];

  const leftVis = Math.min(ls?.visibility ?? 0, le?.visibility ?? 0, lw?.visibility ?? 0);
  const rightVis = Math.min(rs?.visibility ?? 0, re?.visibility ?? 0, rw?.visibility ?? 0);

  let leftElbowAngleDeg: number | null = null;
  if (leftVis >= 0.4 && ls && le && lw) {
    leftElbowAngleDeg =
      wls && wle && wlw && leftVis >= 0.55
        ? calculateAngle3D(wls, wle, wlw)
        : calculateAngle2D(ls, le, lw);
  }

  let rightElbowAngleDeg: number | null = null;
  if (rightVis >= 0.4 && rs && re && rw) {
    rightElbowAngleDeg =
      wrs && wre && wrw && rightVis >= 0.55
        ? calculateAngle3D(wrs, wre, wrw)
        : calculateAngle2D(rs, re, rw);
  }

  let dominantSide: "left" | "right" | "both" = "both";
  let activeElbowAngleDeg: number | null = null;
  if (leftElbowAngleDeg !== null && rightElbowAngleDeg !== null) {
    if (Math.abs(leftVis - rightVis) > 0.25) {
      dominantSide = leftVis > rightVis ? "left" : "right";
      activeElbowAngleDeg =
        dominantSide === "left" ? leftElbowAngleDeg : rightElbowAngleDeg;
    } else {
      dominantSide = "both";
      activeElbowAngleDeg = (leftElbowAngleDeg + rightElbowAngleDeg) / 2;
    }
  } else if (leftElbowAngleDeg !== null) {
    dominantSide = "left";
    activeElbowAngleDeg = leftElbowAngleDeg;
  } else if (rightElbowAngleDeg !== null) {
    dominantSide = "right";
    activeElbowAngleDeg = rightElbowAngleDeg;
  }

  // Knee angle (helpful for distinguishing Knee Push-Up vs full plank)
  const leftKneeVis = Math.min(lh?.visibility ?? 0, lk?.visibility ?? 0, la?.visibility ?? 0);
  const rightKneeVis = Math.min(rh?.visibility ?? 0, rk?.visibility ?? 0, ra?.visibility ?? 0);
  const leftKneeAngle =
    leftKneeVis >= 0.38 && lh && lk && la ? calculateAngle2D(lh, lk, la) : null;
  const rightKneeAngle =
    rightKneeVis >= 0.38 && rh && rk && ra ? calculateAngle2D(rh, rk, ra) : null;

  let kneeAngleDeg: number | null = null;
  if (leftKneeAngle !== null && rightKneeAngle !== null) {
    kneeAngleDeg = (leftKneeAngle + rightKneeAngle) / 2;
  } else {
    kneeAngleDeg = leftKneeAngle ?? rightKneeAngle;
  }

  // Body plank linearity: shoulder -> hip -> ankle (or knee when performing knee push-ups)
  const useKneeAsAnchor = kneeAngleDeg !== null && kneeAngleDeg < 135;
  const leftBodyAngle =
    isReliable(ls, 0.4) &&
    isReliable(lh, 0.4) &&
    (useKneeAsAnchor ? isReliable(lk, 0.38) : isReliable(la, 0.38))
      ? calculateAngle2D(ls, lh, useKneeAsAnchor ? lk! : la!)
      : null;
  const rightBodyAngle =
    isReliable(rs, 0.4) &&
    isReliable(rh, 0.4) &&
    (useKneeAsAnchor ? isReliable(rk, 0.38) : isReliable(ra, 0.38))
      ? calculateAngle2D(rs, rh, useKneeAsAnchor ? rk! : ra!)
      : null;

  let bodyAlignmentAngleDeg: number | null = null;
  if (leftBodyAngle !== null && rightBodyAngle !== null) {
    bodyAlignmentAngleDeg = (leftBodyAngle + rightBodyAngle) / 2;
  } else {
    bodyAlignmentAngleDeg = leftBodyAngle ?? rightBodyAngle;
  }

  // Shoulder flare (hip-shoulder-elbow angle)
  const leftFlare =
    isReliable(lh, 0.4) && isReliable(ls, 0.4) && isReliable(le, 0.4)
      ? calculateAngle2D(lh, ls, le)
      : null;
  const rightFlare =
    isReliable(rh, 0.4) && isReliable(rs, 0.4) && isReliable(re, 0.4)
      ? calculateAngle2D(rh, rs, re)
      : null;
  const shoulderFlareDeg =
    leftFlare !== null && rightFlare !== null
      ? (leftFlare + rightFlare) / 2
      : leftFlare ?? rightFlare;

  // Torso pitch angle relative to horizontal (+ means shoulders higher than hips/ankles = incline/standing)
  const cameraView = estimateCameraView(landmarks);
  let torsoPitchDeg: number | null = null;
  let hipToShoulderDeltaY: number | null = null;
  let ankleToShoulderDeltaY: number | null = null;

  const shoulderMid =
    isReliable(ls, 0.35) && isReliable(rs, 0.35)
      ? midpoint(ls, rs)
      : isReliable(ls, 0.35)
      ? ls
      : isReliable(rs, 0.35)
      ? rs
      : null;

  const hipMid =
    isReliable(lh, 0.35) && isReliable(rh, 0.35)
      ? midpoint(lh, rh)
      : isReliable(lh, 0.35)
      ? lh
      : isReliable(rh, 0.35)
      ? rh
      : null;

  const ankleMid =
    isReliable(la, 0.35) && isReliable(ra, 0.35)
      ? midpoint(la, ra)
      : isReliable(la, 0.35)
      ? la
      : isReliable(ra, 0.35)
      ? ra
      : null;

  if (shoulderMid && hipMid) {
    hipToShoulderDeltaY = hipMid.y - shoulderMid.y; // positive when shoulders are visually higher (smaller y)
    const anchor = ankleMid ?? hipMid;
    if (ankleMid) {
      ankleToShoulderDeltaY = ankleMid.y - shoulderMid.y;
    }
    const dx = Math.abs(anchor.x - shoulderMid.x);
    const dy = anchor.y - shoulderMid.y; // +dy = anchor lower on screen = incline/upright
    // If facing camera (front view), horizontal depth is compressed in 2D; check world Z/Y if available
    if (cameraView === "front" && wls && wrs && worldLandmarks[POSE_LANDMARK.LEFT_HIP] && worldLandmarks[POSE_LANDMARK.RIGHT_HIP]) {
      const wmShoulder = midpoint(wls as LandmarkPoint, wrs as LandmarkPoint);
      const wmHip = midpoint(
        worldLandmarks[POSE_LANDMARK.LEFT_HIP] as LandmarkPoint,
        worldLandmarks[POSE_LANDMARK.RIGHT_HIP] as LandmarkPoint
      );
      const wdy = wmHip.y - wmShoulder.y;
      const wdz = Math.abs(wmHip.z - wmShoulder.z);
      torsoPitchDeg = (Math.atan2(wdy, Math.max(wdz, 0.05)) * 180) / Math.PI;
    } else {
      torsoPitchDeg = (Math.atan2(dy, Math.max(dx, 0.04)) * 180) / Math.PI;
    }
  }

  // Hand-width to shoulder-width ratio
  let handToShoulderWidthRatio: number | null = null;
  let wristVerticalOffsetNorm: number | null = null;
  if (
    isReliable(ls, 0.4) &&
    isReliable(rs, 0.4) &&
    isReliable(lw, 0.4) &&
    isReliable(rw, 0.4) &&
    cameraView !== "side"
  ) {
    const shoulderSpan = distance2D(ls, rs);
    const wristSpan = distance2D(lw, rw);
    if (shoulderSpan > 0.04) {
      handToShoulderWidthRatio = wristSpan / shoulderSpan;
    }
    const wristMidY = (lw.y + rw.y) / 2;
    const shoulderMidY = (ls.y + rs.y) / 2;
    wristVerticalOffsetNorm = wristMidY - shoulderMidY;
  }

  // Asymmetry index for Archer push-ups
  let asymmetryIndex: number | null = null;
  if (leftElbowAngleDeg !== null && rightElbowAngleDeg !== null) {
    asymmetryIndex = Math.abs(leftElbowAngleDeg - rightElbowAngleDeg) / 180;
  }

  // Velocities (normalized units / second)
  const wristMid =
    isReliable(lw, 0.4) && isReliable(rw, 0.4)
      ? midpoint(lw, rw)
      : isReliable(lw, 0.4)
      ? lw
      : isReliable(rw, 0.4)
      ? rw
      : null;

  let shoulderVerticalVelocity = 0;
  let wristVerticalVelocity = 0;

  if (ctx.prevTimestampMs !== null && timestampMs > ctx.prevTimestampMs) {
    const dtSec = (timestampMs - ctx.prevTimestampMs) / 1000;
    if (dtSec > 0 && dtSec < 1.0) {
      if (shoulderMid && ctx.prevShoulderY !== null) {
        // Negative y delta = moving upward on screen -> positive upward velocity
        shoulderVerticalVelocity = (ctx.prevShoulderY - shoulderMid.y) / dtSec;
      }
      if (wristMid && ctx.prevWristY !== null) {
        wristVerticalVelocity = (ctx.prevWristY - wristMid.y) / dtSec;
      }
    }
  }

  ctx.prevShoulderY = shoulderMid ? shoulderMid.y : ctx.prevShoulderY;
  ctx.prevWristY = wristMid ? wristMid.y : ctx.prevWristY;
  ctx.prevTimestampMs = timestampMs;
  ctx.prevElbowAngleDeg = activeElbowAngleDeg;

  // Normalized chest depth progress 0 (locked out ~170°) -> 1 (bottom ~85°)
  const chestDepthRatio =
    activeElbowAngleDeg === null
      ? 0
      : Math.max(0, Math.min(1, (168 - activeElbowAngleDeg) / (168 - 85)));

  return {
    leftElbowAngleDeg,
    rightElbowAngleDeg,
    activeElbowAngleDeg,
    bodyAlignmentAngleDeg,
    kneeAngleDeg,
    shoulderFlareDeg,
    torsoPitchDeg,
    handToShoulderWidthRatio,
    wristVerticalOffsetNorm,
    asymmetryIndex,
    shoulderVerticalVelocity,
    wristVerticalVelocity,
    hipToShoulderDeltaY,
    ankleToShoulderDeltaY,
    chestDepthRatio,
    estimatedCameraView: cameraView,
    dominantSide,
  };
}
