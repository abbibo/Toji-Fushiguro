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

function isReliable(lm: LandmarkPoint | undefined, minVis = 0.36): lm is LandmarkPoint {
  return Boolean(lm && lm.visibility >= minVis);
}

function hasValid3DTriple(
  a: LandmarkPoint | undefined,
  b: LandmarkPoint | undefined,
  c: LandmarkPoint | undefined
): boolean {
  if (!a || !b || !c) return false;
  return distance3D(a, b) > 1e-4 && distance3D(b, c) > 1e-4;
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

  if (!isReliable(ls, 0.3) || !isReliable(rs, 0.3)) {
    return "unknown";
  }

  const shoulderSpan2D = distance2D(ls, rs);
  let torsoLen = 0.25;
  if (isReliable(lh, 0.3) && isReliable(rh, 0.3)) {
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
 * and 3D world landmarks. Consistently uses 3D metric world coordinates whenever
 * available to prevent mid-rep 2D/3D angle snapping.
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

  const wls = worldLandmarks[POSE_LANDMARK.LEFT_SHOULDER];
  const wrs = worldLandmarks[POSE_LANDMARK.RIGHT_SHOULDER];
  const wle = worldLandmarks[POSE_LANDMARK.LEFT_ELBOW];
  const wre = worldLandmarks[POSE_LANDMARK.RIGHT_ELBOW];
  const wlw = worldLandmarks[POSE_LANDMARK.LEFT_WRIST];
  const wrw = worldLandmarks[POSE_LANDMARK.RIGHT_WRIST];

  const leftVis = Math.min(ls?.visibility ?? 0, le?.visibility ?? 0, lw?.visibility ?? 0);
  const rightVis = Math.min(rs?.visibility ?? 0, re?.visibility ?? 0, rw?.visibility ?? 0);

  // Use 3D world coordinates consistently when valid (avoids 15-25 deg 2D/3D flicker jumps)
  let leftElbowAngleDeg: number | null = null;
  if (leftVis >= 0.3 && ls && le && lw) {
    leftElbowAngleDeg = hasValid3DTriple(wls, wle, wlw)
      ? calculateAngle3D(wls!, wle!, wlw!)
      : calculateAngle2D(ls, le, lw);
  }

  let rightElbowAngleDeg: number | null = null;
  if (rightVis >= 0.3 && rs && re && rw) {
    rightElbowAngleDeg = hasValid3DTriple(wrs, wre, wrw)
      ? calculateAngle3D(wrs!, wre!, wrw!)
      : calculateAngle2D(rs, re, rw);
  }

  let dominantSide: "left" | "right" | "both" = "both";
  let activeElbowAngleDeg: number | null = null;
  if (leftElbowAngleDeg !== null && rightElbowAngleDeg !== null) {
    if (Math.abs(leftVis - rightVis) > 0.22) {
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
    leftKneeVis >= 0.32 && lh && lk && la ? calculateAngle2D(lh, lk, la) : null;
  const rightKneeAngle =
    rightKneeVis >= 0.32 && rh && rk && ra ? calculateAngle2D(rh, rk, ra) : null;

  let kneeAngleDeg: number | null = null;
  if (leftKneeAngle !== null && rightKneeAngle !== null) {
    kneeAngleDeg = (leftKneeAngle + rightKneeAngle) / 2;
  } else {
    kneeAngleDeg = leftKneeAngle ?? rightKneeAngle;
  }

  // Body plank linearity: shoulder -> hip -> ankle (or knee when performing knee push-ups)
  const useKneeAsAnchor = kneeAngleDeg !== null && kneeAngleDeg < 135;
  const leftBodyAngle =
    isReliable(ls, 0.34) &&
    isReliable(lh, 0.34) &&
    (useKneeAsAnchor ? isReliable(lk, 0.32) : isReliable(la, 0.32))
      ? calculateAngle2D(ls, lh, useKneeAsAnchor ? lk! : la!)
      : null;
  const rightBodyAngle =
    isReliable(rs, 0.34) &&
    isReliable(rh, 0.34) &&
    (useKneeAsAnchor ? isReliable(rk, 0.32) : isReliable(ra, 0.32))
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
    isReliable(lh, 0.34) && isReliable(ls, 0.34) && isReliable(le, 0.34)
      ? calculateAngle2D(lh, ls, le)
      : null;
  const rightFlare =
    isReliable(rh, 0.34) && isReliable(rs, 0.34) && isReliable(re, 0.34)
      ? calculateAngle2D(rh, rs, re)
      : null;
  const shoulderFlareDeg =
    leftFlare !== null && rightFlare !== null
      ? (leftFlare + rightFlare) / 2
      : leftFlare ?? rightFlare;

  const cameraView = estimateCameraView(landmarks);
  let torsoPitchDeg: number | null = null;
  let hipToShoulderDeltaY: number | null = null;
  let ankleToShoulderDeltaY: number | null = null;
  let shoulderToWristDeltaY: number | null = null;

  const shoulderMid =
    isReliable(ls, 0.32) && isReliable(rs, 0.32)
      ? midpoint(ls, rs)
      : isReliable(ls, 0.32)
      ? ls
      : isReliable(rs, 0.32)
      ? rs
      : null;

  const hipMid =
    isReliable(lh, 0.32) && isReliable(rh, 0.32)
      ? midpoint(lh, rh)
      : isReliable(lh, 0.32)
      ? lh
      : isReliable(rh, 0.32)
      ? rh
      : null;

  const ankleMid =
    isReliable(la, 0.32) && isReliable(ra, 0.32)
      ? midpoint(la, ra)
      : isReliable(la, 0.32)
      ? la
      : isReliable(ra, 0.32)
      ? ra
      : null;

  const wristMidCheck =
    isReliable(lw, 0.32) && isReliable(rw, 0.32)
      ? midpoint(lw, rw)
      : isReliable(lw, 0.32)
      ? lw
      : isReliable(rw, 0.32)
      ? rw
      : null;

  if (shoulderMid && wristMidCheck) {
    shoulderToWristDeltaY = wristMidCheck.y - shoulderMid.y;
  }

  if (shoulderMid && hipMid) {
    hipToShoulderDeltaY = hipMid.y - shoulderMid.y;
    const anchor = ankleMid ?? hipMid;
    if (ankleMid) {
      ankleToShoulderDeltaY = ankleMid.y - shoulderMid.y;
    }
    const dx = Math.abs(anchor.x - shoulderMid.x);
    const dy = anchor.y - shoulderMid.y;
    // In front views, 2D dx/dy compresses depth; require realistic minimum torso depth (0.28m)
    // and prefer 2D hip-to-shoulder vertical delta so floor push-ups never read as +35 deg Incline.
    if (
      cameraView === "front" &&
      wls &&
      wrs &&
      worldLandmarks[POSE_LANDMARK.LEFT_HIP] &&
      worldLandmarks[POSE_LANDMARK.RIGHT_HIP]
    ) {
      const wmShoulder = midpoint(wls, wrs);
      const wmHip = midpoint(
        worldLandmarks[POSE_LANDMARK.LEFT_HIP],
        worldLandmarks[POSE_LANDMARK.RIGHT_HIP]
      );
      const wdy = wmHip.y - wmShoulder.y;
      const wdz = Math.abs(wmHip.z - wmShoulder.z);
      const worldPitch = (Math.atan2(wdy, Math.max(wdz, 0.28)) * 180) / Math.PI;
      // Floor front push-ups keep hipToShoulderDeltaY <= 0.14; clamp spurious front Z-tilt
      torsoPitchDeg =
        hipToShoulderDeltaY <= 0.14 ? Math.min(worldPitch, 14) : worldPitch;
    } else {
      torsoPitchDeg = (Math.atan2(dy, Math.max(dx, 0.04)) * 180) / Math.PI;
    }
  }

  // Detect upright standing/walking vs horizontal/inclined push-up stance
  let isPushUpStance = true;
  if (
    shoulderMid &&
    hipMid &&
    ankleMid &&
    hipToShoulderDeltaY !== null &&
    ankleToShoulderDeltaY !== null
  ) {
    const verticallyStackedStanding =
      ankleToShoulderDeltaY > 0.36 &&
      hipToShoulderDeltaY > 0.17 &&
      (shoulderToWristDeltaY === null ||
        wristMidCheck!.y < hipMid.y + 0.10);
    if (verticallyStackedStanding) {
      isPushUpStance = false;
    }
  }

  let handToShoulderWidthRatio: number | null = null;
  let wristVerticalOffsetNorm: number | null = null;
  if (
    isReliable(ls, 0.34) &&
    isReliable(rs, 0.34) &&
    isReliable(lw, 0.34) &&
    isReliable(rw, 0.34) &&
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

  let asymmetryIndex: number | null = null;
  if (leftElbowAngleDeg !== null && rightElbowAngleDeg !== null) {
    asymmetryIndex = Math.abs(leftElbowAngleDeg - rightElbowAngleDeg) / 180;
  }

  const wristMid =
    isReliable(lw, 0.34) && isReliable(rw, 0.34)
      ? midpoint(lw, rw)
      : isReliable(lw, 0.34)
      ? lw
      : isReliable(rw, 0.34)
      ? rw
      : null;

  let shoulderVerticalVelocity = 0;
  let wristVerticalVelocity = 0;

  if (ctx.prevTimestampMs !== null && timestampMs > ctx.prevTimestampMs) {
    const dtSec = (timestampMs - ctx.prevTimestampMs) / 1000;
    if (dtSec > 0 && dtSec < 1.0) {
      if (shoulderMid && ctx.prevShoulderY !== null) {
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
    shoulderToWristDeltaY,
    isPushUpStance,
    chestDepthRatio,
    estimatedCameraView: cameraView,
    dominantSide,
  };
}
