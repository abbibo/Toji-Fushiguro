import { TrackingFramePacket } from "../vision/types";
import { getCategorySpec, PushUpCategorySlug } from "./categories";
import { ClassificationOutput, PushUpAutoClassifier } from "./classifier";
import { evaluatePushUpForm, FrameFormEvaluation } from "./formValidator";

export type RepPhase =
  | "STANDBY"
  | "STARTING_POSITION"
  | "DESCENDING"
  | "BOTTOM_POSITION"
  | "ASCENDING"
  | "LOCKOUT_CHECK"
  | "UNCERTAIN_TRACKING";

export interface CompletedRepEvent {
  id: string;
  repIndex: number;
  timestampMs: number;
  category: PushUpCategorySlug;
  classificationConfidence: number;
  classificationUncertain: boolean;
  isValid: boolean;
  rejectionReason: string | null;
  correctiveTip: string | null;
  formQualityScore: number;
  minElbowAngleDeg: number;
  avgPlankAngleDeg: number | null;
  durationMs: number;
}

export interface RepEngineSnapshot {
  phase: RepPhase;
  verifiedCount: number;
  rejectedCount: number;
  activeCategory: PushUpCategorySlug;
  classification: ClassificationOutput;
  formEvaluation: FrameFormEvaluation;
  currentElbowAngleDeg: number | null;
  lastRepEvent: CompletedRepEvent | null;
  statusBanner: string;
  isUncertain: boolean;
  consecutiveRejectionCount: number;
  fatigueWarning: string | null;
}

/**
 * Forgiving, tolerance-based 6-state biomechanical push-up validator.
 * Accounts for natural variations in camera angle (front vs 45° vs side),
 * body proportions, and movement speed via multi-signal depth checks
 * (perspective-adjusted elbow threshold OR relative ROM + shoulder vertical drop)
 * and sticky coaching feedback banners.
 */
export class PushUpRepStateMachine {
  private readonly classifier = new PushUpAutoClassifier();
  private phase: RepPhase = "STANDBY";
  private verifiedCount = 0;
  private rejectedCount = 0;
  private totalAttempts = 0;

  private standbyStableSinceMs: number | null = null;
  private repStartMs = 0;
  private lockoutReachedMs = 0;
  private repStartElbowDeg = 165;
  private repStartShoulderWristSpanY: number | null = null;
  private minShoulderWristSpanY: number | null = null;
  private maxChestDropRatio = 0;
  private minElbowAngleDeg = 180;
  private maxAscentElbowDeg = 0;
  private peakShallowRecoveryDeg = 0;

  private repQualitySamples: number[] = [];
  private repPlankSamples: number[] = [];
  private repRejectionCodes: Map<string, { count: number; tip: string }> = new Map();
  private repCategoryVotes: Map<PushUpCategorySlug, number> = new Map();
  private lastRepEvent: CompletedRepEvent | null = null;
  private consecutiveRejectionCount = 0;
  private lastLockedCategory: PushUpCategorySlug = "standard";

  private stickyBannerText: string | null = null;
  private stickyBannerUntilMs = 0;

  public reset(): void {
    this.classifier.reset();
    this.phase = "STANDBY";
    this.verifiedCount = 0;
    this.rejectedCount = 0;
    this.totalAttempts = 0;
    this.standbyStableSinceMs = null;
    this.repStartMs = 0;
    this.lockoutReachedMs = 0;
    this.repStartElbowDeg = 165;
    this.repStartShoulderWristSpanY = null;
    this.minShoulderWristSpanY = null;
    this.maxChestDropRatio = 0;
    this.minElbowAngleDeg = 180;
    this.maxAscentElbowDeg = 0;
    this.peakShallowRecoveryDeg = 0;
    this.repQualitySamples = [];
    this.repPlankSamples = [];
    this.repRejectionCodes.clear();
    this.repCategoryVotes.clear();
    this.lastRepEvent = null;
    this.consecutiveRejectionCount = 0;
    this.lastLockedCategory = "standard";
    this.stickyBannerText = null;
    this.stickyBannerUntilMs = 0;
  }

  private clearActiveRepAccumulators(): void {
    this.minElbowAngleDeg = 180;
    this.maxAscentElbowDeg = 0;
    this.peakShallowRecoveryDeg = 0;
    this.maxChestDropRatio = 0;
    this.minShoulderWristSpanY = null;
    this.repQualitySamples = [];
    this.repPlankSamples = [];
    this.repRejectionCodes.clear();
    this.repCategoryVotes.clear();
  }

  private resolveEffectiveElbowAngle(
    packet: TrackingFramePacket,
    category: PushUpCategorySlug
  ): number | null {
    const m = packet.metrics;
    if (
      (category === "archer" ||
        (m.asymmetryIndex !== null && m.asymmetryIndex > 0.16)) &&
      m.leftElbowAngleDeg !== null &&
      m.rightElbowAngleDeg !== null
    ) {
      return Math.min(m.leftElbowAngleDeg, m.rightElbowAngleDeg);
    }
    return m.activeElbowAngleDeg;
  }

  private getMajorityRepCategory(
    fallback: PushUpCategorySlug
  ): PushUpCategorySlug {
    let bestSlug = fallback;
    let bestCount = -1;
    for (const [slug, count] of this.repCategoryVotes.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestSlug = slug;
      }
    }
    return bestSlug;
  }

  private isBottomDepthSatisfied(
    packet: TrackingFramePacket,
    elbowAngle: number,
    rules: ReturnType<typeof getCategorySpec>["rules"]
  ): boolean {
    // Front views exhibit foreshortened Z depth (~10-18 deg higher elbow readings)
    const viewTolerance = packet.metrics.estimatedCameraView === "front" ? 6 : 0;
    const effectiveMaxAngle = rules.bottomMaxElbowAngleDeg + viewTolerance;
    if (elbowAngle <= effectiveMaxAngle) {
      return true;
    }

    // Relative range-of-motion fallback: strong elbow flexion + chest drop toward wrist line
    const flexionDelta = this.repStartElbowDeg - elbowAngle;
    if (flexionDelta >= 40 && this.maxChestDropRatio >= 0.36 && elbowAngle <= 128) {
      return true;
    }

    return false;
  }

  private emitRep(params: {
    timestampMs: number;
    category: PushUpCategorySlug;
    confidence: number;
    uncertain: boolean;
    isValid: boolean;
    rejectionReason: string | null;
    correctiveTip: string | null;
    qualityScore: number;
  }): CompletedRepEvent {
    this.totalAttempts += 1;
    if (params.isValid) {
      this.verifiedCount += 1;
      this.consecutiveRejectionCount = 0;
      this.stickyBannerText = `Rep #${this.verifiedCount} counted! (${params.qualityScore}% form)`;
      this.stickyBannerUntilMs = params.timestampMs + 2600;
    } else {
      this.rejectedCount += 1;
      this.consecutiveRejectionCount += 1;
      this.stickyBannerText = `Rep not counted: ${
        params.correctiveTip ?? params.rejectionReason ?? "Complete full movement"
      }`;
      this.stickyBannerUntilMs = params.timestampMs + 2800;
    }

    const avgPlank =
      this.repPlankSamples.length > 0
        ? Number(
            (
              this.repPlankSamples.reduce((a, b) => a + b, 0) /
              this.repPlankSamples.length
            ).toFixed(1)
          )
        : null;

    const event: CompletedRepEvent = {
      id: `rep-${params.timestampMs}-${this.totalAttempts}`,
      repIndex: this.totalAttempts,
      timestampMs: params.timestampMs,
      category: params.category,
      classificationConfidence: params.confidence,
      classificationUncertain: params.uncertain,
      isValid: params.isValid,
      rejectionReason: params.rejectionReason,
      correctiveTip: params.correctiveTip,
      formQualityScore: params.qualityScore,
      minElbowAngleDeg: Number(this.minElbowAngleDeg.toFixed(1)),
      avgPlankAngleDeg: avgPlank,
      durationMs: Math.max(0, Math.round(params.timestampMs - this.repStartMs)),
    };

    this.lastRepEvent = event;
    return event;
  }

  public processFrame(packet: TrackingFramePacket): RepEngineSnapshot {
    const classification = this.classifier.classify(packet);
    if (classification.category !== "uncertain") {
      this.lastLockedCategory = classification.category;
    }

    const evalCategory =
      classification.category === "uncertain"
        ? classification.topCandidate ?? this.lastLockedCategory
        : classification.category;

    const spec = getCategorySpec(evalCategory);
    const rules = spec.rules;
    const elbowAngle = this.resolveEffectiveElbowAngle(packet, evalCategory);
    const formEvaluation = evaluatePushUpForm(packet, evalCategory, this.phase);

    // Gate standing/walking, absent, or severely occluded frames without counting invalid reps
    if (
      packet.trackingStatus === "no_person" ||
      packet.trackingStatus === "low_confidence" ||
      elbowAngle === null ||
      !packet.metrics.isPushUpStance ||
      (packet.trackingStatus === "partial_occlusion" &&
        packet.confidenceScore < 0.36)
    ) {
      this.phase = !packet.metrics.isPushUpStance
        ? "STANDBY"
        : "UNCERTAIN_TRACKING";
      this.standbyStableSinceMs = null;
      this.clearActiveRepAccumulators();
      return {
        phase: this.phase,
        verifiedCount: this.verifiedCount,
        rejectedCount: this.rejectedCount,
        activeCategory: evalCategory,
        classification,
        formEvaluation,
        currentElbowAngleDeg: elbowAngle,
        lastRepEvent: this.lastRepEvent,
        statusBanner:
          packet.trackingStatus === "no_person"
            ? "Step into camera view and assume a push-up stance."
            : !packet.metrics.isPushUpStance
            ? "Drop into a push-up plank to start counting automatically."
            : "Tracking confidence low — keep shoulders, elbows, and hands visible.",
        isUncertain: true,
        consecutiveRejectionCount: this.consecutiveRejectionCount,
        fatigueWarning: null,
      };
    }

    if (this.phase === "UNCERTAIN_TRACKING") {
      this.phase = "STANDBY";
      this.standbyStableSinceMs = null;
    }

    const recordFrameSample = () => {
      this.repQualitySamples.push(formEvaluation.qualityScore);
      if (packet.metrics.bodyAlignmentAngleDeg !== null) {
        this.repPlankSamples.push(packet.metrics.bodyAlignmentAngleDeg);
      }
      if (
        packet.metrics.shoulderToWristDeltaY !== null &&
        this.repStartShoulderWristSpanY !== null &&
        this.repStartShoulderWristSpanY > 0.04
      ) {
        const curSpan = packet.metrics.shoulderToWristDeltaY;
        if (
          this.minShoulderWristSpanY === null ||
          curSpan < this.minShoulderWristSpanY
        ) {
          this.minShoulderWristSpanY = curSpan;
        }
        const dropRatio =
          (this.repStartShoulderWristSpanY - curSpan) /
          Math.max(this.repStartShoulderWristSpanY, 0.06);
        this.maxChestDropRatio = Math.max(this.maxChestDropRatio, dropRatio);
      }
      if (classification.category !== "uncertain") {
        this.repCategoryVotes.set(
          classification.category,
          (this.repCategoryVotes.get(classification.category) ?? 0) + 1
        );
      }
      for (const v of formEvaluation.violations) {
        if (v.severity === "rejection") {
          const prev = this.repRejectionCodes.get(v.code);
          this.repRejectionCodes.set(v.code, {
            count: (prev?.count ?? 0) + 1,
            tip: v.message,
          });
        }
      }
    };

    const inPlankRange =
      packet.metrics.bodyAlignmentAngleDeg === null ||
      rules.allowElevatedHips ||
      packet.metrics.bodyAlignmentAngleDeg >= rules.minPlankAlignmentDeg - 15;

    let statusBanner =
      formEvaluation.primaryCue ?? `${spec.shortName} form looks clean.`;

    switch (this.phase) {
      case "STANDBY": {
        if (elbowAngle >= rules.lockoutMinElbowAngleDeg - 5 && inPlankRange) {
          if (this.standbyStableSinceMs === null) {
            this.standbyStableSinceMs = packet.timestampMs;
          }
          if (packet.timestampMs - this.standbyStableSinceMs >= 140) {
            this.phase = "STARTING_POSITION";
            statusBanner = "Ready — lower your chest with control.";
          } else {
            statusBanner = "Hold starting plank position...";
          }
        } else {
          this.standbyStableSinceMs = null;
          statusBanner =
            elbowAngle < rules.lockoutMinElbowAngleDeg - 5
              ? "Straighten your arms at the top to begin."
              : "Align shoulders and hips to start.";
        }
        break;
      }

      case "STARTING_POSITION": {
        // Keep updating baseline top elbow/shoulder span while in top lockout
        this.repStartElbowDeg = Math.max(elbowAngle, rules.lockoutMinElbowAngleDeg);
        if (packet.metrics.shoulderToWristDeltaY !== null) {
          this.repStartShoulderWristSpanY = packet.metrics.shoulderToWristDeltaY;
        }

        if (elbowAngle < rules.startTriggerElbowAngleDeg) {
          this.clearActiveRepAccumulators();
          this.repStartMs = packet.timestampMs;
          this.minElbowAngleDeg = elbowAngle;
          this.peakShallowRecoveryDeg = elbowAngle;
          recordFrameSample();
          this.phase = "DESCENDING";
          statusBanner = formEvaluation.primaryCue ?? "Lowering chest...";
        }
        break;
      }

      case "DESCENDING": {
        recordFrameSample();
        if (elbowAngle < this.minElbowAngleDeg) {
          this.minElbowAngleDeg = elbowAngle;
        }

        if (this.isBottomDepthSatisfied(packet, elbowAngle, rules)) {
          this.phase = "BOTTOM_POSITION";
          // Clear old sticky banner once athlete reaches real depth on next rep
          this.stickyBannerUntilMs = 0;
          statusBanner =
            formEvaluation.primaryCue ?? "Depth reached — press up!";
        } else if (elbowAngle > this.minElbowAngleDeg + 12) {
          this.peakShallowRecoveryDeg = Math.max(
            this.peakShallowRecoveryDeg,
            elbowAngle
          );
          if (this.peakShallowRecoveryDeg >= rules.lockoutMinElbowAngleDeg - 4) {
            // Only count as an attempted shallow rep if they genuinely descended (>=22° bend)
            const meaningfulAttempt =
              this.repStartElbowDeg - this.minElbowAngleDeg >= 22 &&
              this.minElbowAngleDeg < 140;
            if (meaningfulAttempt) {
              const repCat = this.getMajorityRepCategory(evalCategory);
              this.emitRep({
                timestampMs: packet.timestampMs,
                category: repCat,
                confidence: classification.confidence,
                uncertain: classification.category === "uncertain",
                isValid: false,
                rejectionReason: "insufficient_depth",
                correctiveTip: `Lower chest slightly further (reached ${Math.round(
                  this.minElbowAngleDeg
                )}°).`,
                qualityScore: 48,
              });
            }
            this.clearActiveRepAccumulators();
            this.phase = "STARTING_POSITION";
          }
        }
        break;
      }

      case "BOTTOM_POSITION": {
        recordFrameSample();
        if (elbowAngle < this.minElbowAngleDeg) {
          this.minElbowAngleDeg = elbowAngle;
        }
        if (elbowAngle >= this.minElbowAngleDeg + 7) {
          this.maxAscentElbowDeg = elbowAngle;
          this.phase = "ASCENDING";
          statusBanner =
            formEvaluation.primaryCue ?? "Press up to full extension.";
        }
        break;
      }

      case "ASCENDING": {
        recordFrameSample();
        if (elbowAngle > this.maxAscentElbowDeg) {
          this.maxAscentElbowDeg = elbowAngle;
        }
        if (elbowAngle >= rules.lockoutMinElbowAngleDeg) {
          this.lockoutReachedMs = packet.timestampMs;
          this.phase = "LOCKOUT_CHECK";
        } else if (elbowAngle < this.maxAscentElbowDeg - 14) {
          // Started next rep without extending back near lockout
          const repCat = this.getMajorityRepCategory(evalCategory);
          this.emitRep({
            timestampMs: packet.timestampMs,
            category: repCat,
            confidence: classification.confidence,
            uncertain: classification.category === "uncertain",
            isValid: false,
            rejectionReason: "incomplete_lockout",
            correctiveTip: "Extend your arms at the top before the next rep.",
            qualityScore: 52,
          });
          this.clearActiveRepAccumulators();
          this.repStartMs = packet.timestampMs;
          this.minElbowAngleDeg = elbowAngle;
          this.phase = "DESCENDING";
        }
        break;
      }

      case "LOCKOUT_CHECK": {
        recordFrameSample();
        if (elbowAngle < rules.lockoutMinElbowAngleDeg - 8) {
          const repCat = this.getMajorityRepCategory(evalCategory);
          this.emitRep({
            timestampMs: packet.timestampMs,
            category: repCat,
            confidence: classification.confidence,
            uncertain: classification.category === "uncertain",
            isValid: false,
            rejectionReason: "incomplete_lockout",
            correctiveTip: "Extend your arms at the top before dropping again.",
            qualityScore: 54,
          });
          this.clearActiveRepAccumulators();
          this.repStartMs = packet.timestampMs;
          this.minElbowAngleDeg = elbowAngle;
          this.phase = "DESCENDING";
          break;
        }

        const lockoutHoldMs = packet.timestampMs - this.lockoutReachedMs;
        const repDurationMs = packet.timestampMs - this.repStartMs;
        if (lockoutHoldMs >= 40 || repDurationMs >= rules.minRepDurationMs) {
          const repCat = this.getMajorityRepCategory(evalCategory);
          const repRules = getCategorySpec(repCat).rules;
          const avgQuality =
            this.repQualitySamples.length > 0
              ? Math.round(
                  this.repQualitySamples.reduce((a, b) => a + b, 0) /
                    this.repQualitySamples.length
                )
              : formEvaluation.qualityScore;

          // Only reject on sustained severe form breakdown (>= 40% of rep frames)
          let primaryRejection: { code: string; tip: string } | null = null;
          const frameThreshold = Math.max(
            3,
            Math.floor(this.repQualitySamples.length * 0.4)
          );
          for (const [code, data] of this.repRejectionCodes.entries()) {
            if (data.count >= frameThreshold) {
              primaryRejection = { code, tip: data.tip };
              break;
            }
          }

          if (repDurationMs < repRules.minRepDurationMs) {
            this.emitRep({
              timestampMs: packet.timestampMs,
              category: repCat,
              confidence: classification.confidence,
              uncertain: classification.category === "uncertain",
              isValid: false,
              rejectionReason: "too_fast",
              correctiveTip: "Slow slightly — control your descent and press.",
              qualityScore: Math.min(avgQuality, 50),
            });
          } else if (primaryRejection) {
            this.emitRep({
              timestampMs: packet.timestampMs,
              category: repCat,
              confidence: classification.confidence,
              uncertain: classification.category === "uncertain",
              isValid: false,
              rejectionReason: primaryRejection.code,
              correctiveTip: primaryRejection.tip,
              qualityScore: Math.min(avgQuality, 55),
            });
          } else if (avgQuality < repRules.minQualityScoreToCount) {
            this.emitRep({
              timestampMs: packet.timestampMs,
              category: repCat,
              confidence: classification.confidence,
              uncertain: classification.category === "uncertain",
              isValid: false,
              rejectionReason: "form_breakdown",
              correctiveTip:
                formEvaluation.primaryCue ??
                "Keep your core tight and finish full range.",
              qualityScore: avgQuality,
            });
          } else {
            this.emitRep({
              timestampMs: packet.timestampMs,
              category: repCat,
              confidence: classification.confidence,
              uncertain: classification.category === "uncertain",
              isValid: true,
              rejectionReason: null,
              correctiveTip: null,
              qualityScore: avgQuality,
            });
          }

          this.clearActiveRepAccumulators();
          this.phase = "STARTING_POSITION";
        }
        break;
      }
    }

    if (
      this.stickyBannerText &&
      packet.timestampMs <= this.stickyBannerUntilMs
    ) {
      statusBanner = this.stickyBannerText;
    }

    const fatigueWarning =
      this.consecutiveRejectionCount >= 3
        ? "3 consecutive reps missed targets — check camera framing or take a 30s rest."
        : null;

    return {
      phase: this.phase,
      verifiedCount: this.verifiedCount,
      rejectedCount: this.rejectedCount,
      activeCategory: evalCategory,
      classification,
      formEvaluation,
      currentElbowAngleDeg: elbowAngle,
      lastRepEvent: this.lastRepEvent,
      statusBanner,
      isUncertain: classification.category === "uncertain",
      consecutiveRejectionCount: this.consecutiveRejectionCount,
      fatigueWarning,
    };
  }
}
