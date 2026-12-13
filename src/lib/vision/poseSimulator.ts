import { POSE_LANDMARK, RawLandmarkInput } from "./types";

export type SimulationPreset =
  | "standard_clean"
  | "wide_clean"
  | "close_clean"
  | "diamond_clean"
  | "incline_clean"
  | "decline_clean"
  | "knee_clean"
  | "archer_clean"
  | "pike_clean"
  | "explosive_clean"
  | "fault_hip_sag"
  | "fault_shallow"
  | "fault_no_lockout"
  | "fault_occlusion";

function makeBlankPose(): RawLandmarkInput[] {
  return Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.2,
    presence: 0.2,
  }));
}

/**
 * Generates an anatomically consistent 33-landmark pose at cycle progress `u` in [0..1]
 * (0 = top lockout, 0.5 = bottom inflection, 1 = top lockout) for deterministic
 * QA testing, simulator playback without a webcam, and unit verification.
 */
export function generateSyntheticPoseFrame(
  preset: SimulationPreset,
  cycleProgress: number,
  frameElapsedMs = 0
): RawLandmarkInput[] {
  const lm = makeBlankPose();
  const clamped = Math.max(0, Math.min(1, cycleProgress));
  const rawDepth = 0.5 - 0.5 * Math.cos(clamped * Math.PI * 2);

  // fault_no_lockout begins with an initial clean lockout entry (<750ms) and then stops short of lockout
  const inInitialLockout = preset === "fault_no_lockout" && frameElapsedMs < 750;
  const depthFactor =
    preset === "fault_shallow"
      ? rawDepth * 0.28
      : preset === "fault_no_lockout"
      ? inInitialLockout
        ? rawDepth * 0.2
        : 0.4 + rawDepth * 0.6
      : rawDepth;

  const shoulderBaseX = 0.33;
  const hipBaseX = 0.54;
  const ankleBaseX = 0.74;

  // Shoulders span ~0.072 (45-deg perspective against ~0.22 torso length => ratio ~0.33)
  const shoulderHalfDx = 0.032;
  const shoulderHalfDy = 0.014;
  let handHalfDx = 0.041; // wristSpan ~0.086 => ~1.20x shoulder span (Standard)
  let handHalfDy = 0.012;
  // Realistic floor plank geometry: top pitch ~15° -> bottom pitch ~1° (safely below Incline 21°)
  let shoulderTopY = 0.57;
  let hipTopY = 0.61;
  let kneeTopY = 0.65;
  let ankleTopY = 0.69;
  let elbowFlareZ = 0.02;

  switch (preset) {
    case "wide_clean":
      handHalfDx = 0.062; // ~1.76x shoulder span
      elbowFlareZ = 0.055;
      break;
    case "close_clean":
      handHalfDx = 0.025; // ~0.74x shoulder span
      elbowFlareZ = 0.006;
      break;
    case "diamond_clean":
      handHalfDx = 0.008; // ~0.28x shoulder span
      handHalfDy = 0.006;
      elbowFlareZ = 0.004;
      break;
    case "incline_clean":
      shoulderTopY = 0.28;
      hipTopY = 0.44;
      kneeTopY = 0.56;
      ankleTopY = 0.68;
      break;
    case "decline_clean":
      shoulderTopY = 0.59;
      hipTopY = 0.525;
      kneeTopY = 0.475;
      ankleTopY = 0.425;
      break;
    case "knee_clean":
      // Straight shoulder-hip-knee plank line, with ankles bent upward behind knees
      shoulderTopY = 0.54;
      hipTopY = 0.60;
      kneeTopY = 0.66;
      ankleTopY = 0.51;
      break;
    case "archer_clean":
      handHalfDx = 0.060;
      elbowFlareZ = 0.045;
      break;
    case "pike_clean":
      shoulderTopY = 0.56;
      hipTopY = 0.28;
      kneeTopY = 0.48;
      ankleTopY = 0.66;
      break;
    default:
      break;
  }

  const floorWristY =
    preset === "incline_clean"
      ? 0.52
      : preset === "decline_clean"
      ? 0.77
      : 0.75;

  // Smooth plyometric upward impulse during concentric top (u in 0.72..0.94)
  let explosiveLift = 0;
  let explosiveWristLift = 0;
  if (preset === "explosive_clean" && clamped >= 0.72 && clamped <= 0.94) {
    const phase = (clamped - 0.72) / 0.22;
    const pulse = Math.sin(phase * Math.PI);
    explosiveLift = -0.14 * pulse;
    explosiveWristLift = -0.065 * pulse;
  }

  const dropPx = depthFactor * (floorWristY - shoulderTopY - 0.045);
  const currentShoulderY = shoulderTopY + dropPx + explosiveLift;
  const hipSagExtra = preset === "fault_hip_sag" ? depthFactor * 0.14 : 0;
  const currentHipY =
    hipTopY +
    dropPx * (preset === "pike_clean" ? 0.16 : 0.48) +
    explosiveLift * 0.45 +
    hipSagExtra;
  const currentKneeY = kneeTopY + dropPx * 0.22;
  const wristY = floorWristY + explosiveWristLift;

  const leftFlex = depthFactor;
  const rightFlex = preset === "archer_clean" ? depthFactor * 0.08 : depthFactor;

  const setPt = (idx: number, x: number, y: number, z = 0, vis = 0.96) => {
    lm[idx] = { x, y, z, visibility: vis, presence: vis };
  };

  setPt(POSE_LANDMARK.NOSE, shoulderBaseX - 0.05, currentShoulderY - 0.05, -0.04, 0.95);
  setPt(POSE_LANDMARK.LEFT_EYE, shoulderBaseX - 0.06, currentShoulderY - 0.06, -0.04, 0.9);
  setPt(POSE_LANDMARK.RIGHT_EYE, shoulderBaseX - 0.04, currentShoulderY - 0.06, -0.04, 0.9);

  const lsX = shoulderBaseX - shoulderHalfDx;
  const lsY = currentShoulderY + shoulderHalfDy;
  const lsZ = -0.09;
  const rsX = shoulderBaseX + shoulderHalfDx;
  const rsY = currentShoulderY - shoulderHalfDy;
  const rsZ = 0.09;
  setPt(POSE_LANDMARK.LEFT_SHOULDER, lsX, lsY, lsZ);
  setPt(POSE_LANDMARK.RIGHT_SHOULDER, rsX, rsY, rsZ);

  const lwX = shoulderBaseX - handHalfDx;
  const lwY = wristY + handHalfDy;
  const lwZ = -handHalfDx * 1.4;
  const rwX = shoulderBaseX + handHalfDx;
  const rwY = wristY - handHalfDy;
  const rwZ = handHalfDx * 1.4;
  setPt(POSE_LANDMARK.LEFT_WRIST, lwX, lwY, lwZ);
  setPt(POSE_LANDMARK.RIGHT_WRIST, rwX, rwY, rwZ);

  const straightLeX = (lsX + lwX) / 2;
  const straightLeY = (lsY + lwY) / 2;
  const straightLeZ = (lsZ + lwZ) / 2;
  const bentLeX = lwX + 0.13;
  const bentLeY = lsY - 0.015;
  const bentLeZ = lwZ - elbowFlareZ;

  setPt(
    POSE_LANDMARK.LEFT_ELBOW,
    straightLeX + (bentLeX - straightLeX) * leftFlex,
    straightLeY + (bentLeY - straightLeY) * leftFlex,
    straightLeZ + (bentLeZ - straightLeZ) * leftFlex
  );

  const straightReX = (rsX + rwX) / 2;
  const straightReY = (rsY + rwY) / 2;
  const straightReZ = (rsZ + rwZ) / 2;
  const bentReX = rwX + 0.13;
  const bentReY = rsY - 0.015;
  const bentReZ = rwZ + elbowFlareZ;

  setPt(
    POSE_LANDMARK.RIGHT_ELBOW,
    straightReX + (bentReX - straightReX) * rightFlex,
    straightReY + (bentReY - straightReY) * rightFlex,
    straightReZ + (bentReZ - straightReZ) * rightFlex
  );

  setPt(POSE_LANDMARK.LEFT_HIP, hipBaseX - 0.015, currentHipY + 0.01, -0.07);
  setPt(POSE_LANDMARK.RIGHT_HIP, hipBaseX + 0.015, currentHipY - 0.01, 0.07);

  const kneeX = preset === "knee_clean" ? hipBaseX + 0.14 : (hipBaseX + ankleBaseX) / 2;
  setPt(POSE_LANDMARK.LEFT_KNEE, kneeX - 0.012, currentKneeY + 0.01, -0.06);
  setPt(POSE_LANDMARK.RIGHT_KNEE, kneeX + 0.012, currentKneeY - 0.01, 0.06);

  const ankleX = preset === "knee_clean" ? kneeX + 0.07 : ankleBaseX;
  setPt(POSE_LANDMARK.LEFT_ANKLE, ankleX - 0.01, ankleTopY + 0.01, -0.05);
  setPt(POSE_LANDMARK.RIGHT_ANKLE, ankleX + 0.01, ankleTopY - 0.01, 0.05);

  if (
    preset === "fault_occlusion" &&
    frameElapsedMs % 4000 > 1200 &&
    frameElapsedMs % 4000 < 2700
  ) {
    for (const idx of [
      POSE_LANDMARK.LEFT_SHOULDER,
      POSE_LANDMARK.LEFT_ELBOW,
      POSE_LANDMARK.LEFT_WRIST,
      POSE_LANDMARK.RIGHT_ELBOW,
      POSE_LANDMARK.RIGHT_WRIST,
    ]) {
      lm[idx].visibility = 0.12;
      lm[idx].presence = 0.12;
    }
  }

  return lm;
}
