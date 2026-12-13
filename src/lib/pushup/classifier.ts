import { TrackingFramePacket } from "../vision/types";
import { PushUpCategorySlug } from "./categories";

export type ClassificationResultSlug = PushUpCategorySlug | "uncertain";

export interface ClassificationOutput {
  category: ClassificationResultSlug;
  confidence: number; // 0..1
  topCandidate: PushUpCategorySlug;
  secondCandidate: PushUpCategorySlug;
  reason: string;
  cameraGuidance: string | null;
}

const ALL_SLUGS: PushUpCategorySlug[] = [
  "standard",
  "wide",
  "narrow",
  "diamond",
  "incline",
  "decline",
  "knee",
  "archer",
  "pike",
  "explosive",
];

/**
 * Classifies push-up variations automatically using spatial geometry and
 * a sliding temporal kinematic window (velocities + elbow asymmetry).
 * Explicitly surfaces `"uncertain"` when camera angle or confidence makes
 * hand-width variations ambiguous instead of silently guessing.
 */
export class PushUpAutoClassifier {
  private readonly historyWindow: Array<Record<PushUpCategorySlug, number>> = [];
  private readonly windowSize = 12;
  private peakRecentShoulderVel = 0;
  private peakRecentAsymmetry = 0;
  private peakVelDecayTimestamp = 0;
  private currentCategory: ClassificationResultSlug = "uncertain";

  public reset(): void {
    this.historyWindow.length = 0;
    this.peakRecentShoulderVel = 0;
    this.peakRecentAsymmetry = 0;
    this.peakVelDecayTimestamp = 0;
    this.currentCategory = "uncertain";
  }

  public classify(packet: TrackingFramePacket): ClassificationOutput {
    if (
      packet.trackingStatus === "no_person" ||
      packet.trackingStatus === "low_confidence" ||
      packet.confidenceScore < 0.38 ||
      !packet.metrics.isPushUpStance
    ) {
      return {
        category: "uncertain",
        confidence: packet.confidenceScore,
        topCandidate: "standard",
        secondCandidate: "wide",
        reason: !packet.metrics.isPushUpStance
          ? "Standing or walking detected — assume push-up stance to classify"
          : "Insufficient pose confidence for automatic classification",
        cameraGuidance: !packet.metrics.isPushUpStance
          ? "Drop into your push-up position to begin automatic tracking."
          : "Ensure upper body and hands are clearly visible.",
      };
    }

    const m = packet.metrics;
    const dtDecaySec =
      this.peakVelDecayTimestamp > 0
        ? Math.max(0, (packet.timestampMs - this.peakVelDecayTimestamp) / 1000)
        : 0;
    this.peakVelDecayTimestamp = packet.timestampMs;

    if (dtDecaySec > 0 && dtDecaySec < 5) {
      this.peakRecentShoulderVel *= Math.exp(-dtDecaySec / 2.2);
      this.peakRecentAsymmetry *= Math.exp(-dtDecaySec / 2.2);
    }

    // Only capture explosive velocity spikes while hands stay below shoulders in push-up stance
    if (m.isPushUpStance && (m.shoulderToWristDeltaY ?? 0.1) > 0.02) {
      this.peakRecentShoulderVel = Math.max(
        this.peakRecentShoulderVel,
        m.shoulderVerticalVelocity
      );
    }
    if (m.asymmetryIndex !== null) {
      this.peakRecentAsymmetry = Math.max(
        this.peakRecentAsymmetry,
        m.asymmetryIndex
      );
    }

    const scores: Record<PushUpCategorySlug, number> = {
      standard: 0.4,
      wide: 0.1,
      narrow: 0.1,
      diamond: 0.05,
      incline: 0.05,
      decline: 0.05,
      knee: 0.05,
      archer: 0.05,
      pike: 0.05,
      explosive: 0.05,
    };

    const ratio = m.handToShoulderWidthRatio;
    const pitch = m.torsoPitchDeg ?? 0;
    const bodyAngle = m.bodyAlignmentAngleDeg ?? 175;
    const kneeAngle = m.kneeAngleDeg ?? 175;
    const hipAboveShoulder =
      m.hipToShoulderDeltaY !== null && m.hipToShoulderDeltaY < -0.06;
    // Pike forms an inverted V (bent hip <135° and hips higher than both shoulders and ankles)
    const isPikePosture =
      hipAboveShoulder &&
      bodyAngle < 135 &&
      (m.ankleToShoulderDeltaY === null ||
        (m.hipToShoulderDeltaY ?? 0) < m.ankleToShoulderDeltaY - 0.05);

    // 1. Pike Push-Up: inverted V with hips elevated high above shoulders & ankles
    if (isPikePosture) {
      scores.pike += 2.6;
      scores.standard -= 0.3;
    }

    // 2. Knee Push-Up: distinct bent knees (<132°) while torso-thigh remains straight
    if (kneeAngle < 132 && !isPikePosture) {
      scores.knee += 2.4;
      scores.standard -= 0.25;
    }

    // 3. Incline vs Decline (torso pitch relative to horizontal; in front view require strong 2D vertical hip separation)
    const frontInclineConfirmed =
      m.estimatedCameraView !== "front" ||
      ((m.hipToShoulderDeltaY ?? 0) > 0.16 && pitch > 24);
    const isInclinePitch =
      !isPikePosture &&
      kneeAngle >= 135 &&
      pitch > 21 &&
      pitch < 55 &&
      frontInclineConfirmed &&
      this.peakRecentShoulderVel < 0.55;
    const isDeclinePitch =
      !isPikePosture &&
      kneeAngle >= 135 &&
      bodyAngle >= 145 &&
      pitch < -7 &&
      pitch > -45;

    if (isInclinePitch) {
      scores.incline += 2.6;
      scores.standard -= 0.3;
    } else if (isDeclinePitch) {
      scores.decline += 2.75;
      scores.standard -= 0.3;
    }

    // 4. Explosive Push-Up: strong concentric shoulder upward velocity burst
    const isExplosive = this.peakRecentShoulderVel > 0.65 && !isPikePosture;
    if (isExplosive) {
      scores.explosive += 2.85;
      scores.standard -= 0.3;
    }

    // 5. Archer Push-Up: wide stance + sustained unilateral elbow asymmetry (>30° diff -> >0.165)
    const isArcher =
      this.peakRecentAsymmetry > 0.165 && (ratio === null || ratio > 1.25);
    if (isArcher) {
      scores.archer += 2.75;
    }

    // 6. Hand-width variations (only on horizontal floor planks, front/45-deg view)
    let cameraGuidance: string | null = null;
    if (m.estimatedCameraView === "side") {
      cameraGuidance =
        "Side profile detected: angle camera ~45° to automatically distinguish Standard, Wide, Close-Grip, and Diamond stances.";
    } else if (
      ratio !== null &&
      !isPikePosture &&
      kneeAngle >= 135 &&
      !isInclinePitch &&
      !isDeclinePitch &&
      !isExplosive &&
      !isArcher
    ) {
      if (ratio < 0.50) {
        scores.diamond += 2.45;
      } else if (ratio < 0.92) {
        scores.narrow += 2.25;
      } else if (ratio <= 1.46) {
        scores.standard += 1.9;
      } else {
        scores.wide += 2.25;
      }
    }

    // Smooth scores over sliding window
    this.historyWindow.push(scores);
    if (this.historyWindow.length > this.windowSize) {
      this.historyWindow.shift();
    }

    const averaged: Record<PushUpCategorySlug, number> = {
      standard: 0,
      wide: 0,
      narrow: 0,
      diamond: 0,
      incline: 0,
      decline: 0,
      knee: 0,
      archer: 0,
      pike: 0,
      explosive: 0,
    };

    for (const frameScores of this.historyWindow) {
      for (const slug of ALL_SLUGS) {
        averaged[slug] += frameScores[slug];
      }
    }

    // Softmax confidence conversion
    const expScores: Record<PushUpCategorySlug, number> = {} as Record<
      PushUpCategorySlug,
      number
    >;
    let expSum = 0;
    for (const slug of ALL_SLUGS) {
      const val = Math.exp(averaged[slug] / this.historyWindow.length);
      expScores[slug] = val;
      expSum += val;
    }

    const ranked = ALL_SLUGS.map((slug) => ({
      slug,
      prob: expScores[slug] / Math.max(expSum, 1e-6),
    })).sort((a, b) => b.prob - a.prob);

    const top = ranked[0];
    const second = ranked[1];
    const margin = top.prob - second.prob;

    // If pure side profile without distinct Incline/Decline/Knee/Pike/Explosive signal,
    // acknowledge lateral hand-width uncertainty or high-confidence fallback cleanly.
    const isUnobservedHandWidthInSideView =
      m.estimatedCameraView === "side" &&
      top.slug === "standard" &&
      top.prob < 0.55;

    if (top.prob < 0.32 || margin < 0.05 || isUnobservedHandWidthInSideView) {
      this.currentCategory = "uncertain";
      return {
        category: "uncertain",
        confidence: Number(top.prob.toFixed(2)),
        topCandidate: top.slug,
        secondCandidate: second.slug,
        reason: isUnobservedHandWidthInSideView
          ? "Side view hides hand spacing width; angle camera ~45° for full category certainty"
          : "Movement signature transitioning or ambiguous",
        cameraGuidance,
      };
    }

    // Convert relative softmax dominance into intuitive confidence 0.62..0.99
    const normalizedConfidence = Math.min(
      0.99,
      Math.max(0.62, 0.55 + (top.prob - second.prob) * 1.1)
    );
    this.currentCategory = top.slug;

    return {
      category: top.slug,
      confidence: Number(normalizedConfidence.toFixed(2)),
      topCandidate: top.slug,
      secondCandidate: second.slug,
      reason: `Classified ${top.slug} via pose geometry & temporal kinematics`,
      cameraGuidance,
    };
  }

  public getCurrentCategory(): ClassificationResultSlug {
    return this.currentCategory;
  }
}
