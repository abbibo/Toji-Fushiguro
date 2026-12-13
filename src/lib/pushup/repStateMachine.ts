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
 * Deterministic 6-state biomechanical push-up repetition validator combining
 * automatic variation classification, form quality scoring, and occlusion-safe
 * uncertainty gating.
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

  public reset(): void {
    this.classifier.reset();
    this.phase = "STANDBY";
    this.verifiedCount = 0;
    this.rejectedCount = 0;
    this.totalAttempts = 0;
    this.standbyStableSinceMs = null;
    this.repStartMs = 0;
    this.lockoutReachedMs = 0;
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
  }

  private clearActiveRepAccumulators(): void {
    this.minElbowAngleDeg = 180;
    this.maxAscentElbowDeg = 0;
    this.peakShallowRecoveryDeg = 0;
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
      (category === "archer" || (m.asymmetryIndex !== null && m.asymmetryIndex > 0.16)) &&
      m.leftElbowAngleDeg !== null &&
      m.rightElbowAngleDeg !== null
    ) {
      return Math.min(m.leftElbowAngleDeg, m.rightElbowAngleDeg);
    }
    return m.activeElbowAngleDeg;
  }

  private getMajorityRepCategory(fallback: PushUpCategorySlug): PushUpCategorySlug {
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
    } else {
      this.rejectedCount += 1;
      this.consecutiveRejectionCount += 1;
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

    // Gate uncertain / occluded / absent tracking cleanly
    if (
      packet.trackingStatus === "no_person" ||
      packet.trackingStatus === "low_confidence" ||
      elbowAngle === null ||
      (packet.trackingStatus === "partial_occlusion" && packet.confidenceScore < 0.42)
    ) {
      this.phase = "UNCERTAIN_TRACKING";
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
            : "Tracking confidence low — keep full body visible without obstruction.",
        isUncertain: true,
        consecutiveRejectionCount: this.consecutiveRejectionCount,
        fatigueWarning: null,
      };
    }

    // Recover from UNCERTAIN_TRACKING back to STANDBY
    if (this.phase === "UNCERTAIN_TRACKING") {
      this.phase = "STANDBY";
      this.standbyStableSinceMs = null;
    }

    const recordFrameSample = () => {
      this.repQualitySamples.push(formEvaluation.qualityScore);
      if (packet.metrics.bodyAlignmentAngleDeg !== null) {
        this.repPlankSamples.push(packet.metrics.bodyAlignmentAngleDeg);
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
      packet.metrics.bodyAlignmentAngleDeg >= rules.minPlankAlignmentDeg - 18;

    let statusBanner = formEvaluation.primaryCue ?? `${spec.shortName} form looks clean.`;

    switch (this.phase) {
      case "STANDBY": {
        if (elbowAngle >= rules.lockoutMinElbowAngleDeg - 4 && inPlankRange) {
          if (this.standbyStableSinceMs === null) {
            this.standbyStableSinceMs = packet.timestampMs;
          }
          if (packet.timestampMs - this.standbyStableSinceMs >= 160) {
            this.phase = "STARTING_POSITION";
            statusBanner = "Ready — begin lowering your chest with control.";
          } else {
            statusBanner = "Hold starting plank position...";
          }
        } else {
          this.standbyStableSinceMs = null;
          statusBanner =
            elbowAngle < rules.lockoutMinElbowAngleDeg - 4
              ? "Extend your arms fully at the top to begin tracking."
              : "Align shoulders, hips, and ankles to start.";
        }
        break;
      }

      case "STARTING_POSITION": {
        if (elbowAngle < rules.startTriggerElbowAngleDeg) {
          this.clearActiveRepAccumulators();
          this.repStartMs = packet.timestampMs;
          this.minElbowAngleDeg = elbowAngle;
          this.peakShallowRecoveryDeg = elbowAngle;
          recordFrameSample();
          this.phase = "DESCENDING";
          statusBanner = formEvaluation.primaryCue ?? "Lowering — keep core tight.";
        }
        break;
      }

      case "DESCENDING": {
        recordFrameSample();
        if (elbowAngle < this.minElbowAngleDeg) {
          this.minElbowAngleDeg = elbowAngle;
        }
        if (elbowAngle <= rules.bottomMaxElbowAngleDeg) {
          this.phase = "BOTTOM_POSITION";
          statusBanner = formEvaluation.primaryCue ?? "Depth reached — press up smoothly.";
        } else if (elbowAngle > this.minElbowAngleDeg + 10) {
          // User reversed direction before achieving required bottom depth
          this.peakShallowRecoveryDeg = Math.max(
            this.peakShallowRecoveryDeg,
            elbowAngle
          );
          if (this.peakShallowRecoveryDeg >= rules.lockoutMinElbowAngleDeg - 6) {
            const repCat = this.getMajorityRepCategory(evalCategory);
            this.emitRep({
              timestampMs: packet.timestampMs,
              category: repCat,
              confidence: classification.confidence,
              uncertain: classification.category === "uncertain",
              isValid: false,
              rejectionReason: "insufficient_depth",
              correctiveTip: "Lower your chest further.",
              qualityScore: 42,
            });
            this.clearActiveRepAccumulators();
            this.phase = "STARTING_POSITION";
            statusBanner = "Rep not counted: Lower your chest further.";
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
          statusBanner = formEvaluation.primaryCue ?? "Drive up to full arm extension.";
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
        } else if (elbowAngle < this.maxAscentElbowDeg - 12) {
          // Started another descent without locking out at top
          const repCat = this.getMajorityRepCategory(evalCategory);
          this.emitRep({
            timestampMs: packet.timestampMs,
            category: repCat,
            confidence: classification.confidence,
            uncertain: classification.category === "uncertain",
            isValid: false,
            rejectionReason: "incomplete_lockout",
            correctiveTip: "Extend your arms fully at the top.",
            qualityScore: 48,
          });
          this.clearActiveRepAccumulators();
          this.repStartMs = packet.timestampMs;
          this.minElbowAngleDeg = elbowAngle;
          this.phase = "DESCENDING";
          statusBanner = "Rep not counted: Extend your arms fully at the top.";
        }
        break;
      }

      case "LOCKOUT_CHECK": {
        recordFrameSample();
        if (elbowAngle < rules.lockoutMinElbowAngleDeg - 6) {
          // Dropped immediately before stabilizing lockout
          const repCat = this.getMajorityRepCategory(evalCategory);
          this.emitRep({
            timestampMs: packet.timestampMs,
            category: repCat,
            confidence: classification.confidence,
            uncertain: classification.category === "uncertain",
            isValid: false,
            rejectionReason: "incomplete_lockout",
            correctiveTip: "Extend your arms fully at the top.",
            qualityScore: 52,
          });
          this.clearActiveRepAccumulators();
          this.repStartMs = packet.timestampMs;
          this.minElbowAngleDeg = elbowAngle;
          this.phase = "DESCENDING";
          break;
        }

        const lockoutHoldMs = packet.timestampMs - this.lockoutReachedMs;
        const repDurationMs = packet.timestampMs - this.repStartMs;
        if (lockoutHoldMs >= 50 || repDurationMs >= rules.minRepDurationMs) {
          const repCat = this.getMajorityRepCategory(evalCategory);
          const repRules = getCategorySpec(repCat).rules;
          const avgQuality =
            this.repQualitySamples.length > 0
              ? Math.round(
                  this.repQualitySamples.reduce((a, b) => a + b, 0) /
                    this.repQualitySamples.length
                )
              : formEvaluation.qualityScore;

          // Evaluate dominant rejection fault across rep frames (>= 25% of frames)
          let primaryRejection: { code: string; tip: string } | null = null;
          const frameThreshold = Math.max(2, Math.floor(this.repQualitySamples.length * 0.25));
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
              correctiveTip: "Control your tempo — avoid bouncing through reps.",
              qualityScore: Math.min(avgQuality, 54),
            });
            statusBanner = "Rep not counted: Control your tempo.";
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
            statusBanner = `Rep not counted: ${primaryRejection.tip}`;
          } else if (avgQuality < repRules.minQualityScoreToCount) {
            this.emitRep({
              timestampMs: packet.timestampMs,
              category: repCat,
              confidence: classification.confidence,
              uncertain: classification.category === "uncertain",
              isValid: false,
              rejectionReason: "form_breakdown",
              correctiveTip:
                formEvaluation.primaryCue ?? "Maintain stricter plank and elbow control.",
              qualityScore: avgQuality,
            });
            statusBanner = "Rep not counted: Maintain clean plank alignment.";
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
            statusBanner = `Rep #${this.verifiedCount} verified (${avgQuality}% form)`;
          }

          this.clearActiveRepAccumulators();
          this.phase = "STARTING_POSITION";
        }
        break;
      }
    }

    const fatigueWarning =
      this.consecutiveRejectionCount >= 3
        ? "3 consecutive reps missed form targets — take a 30–60s rest or switch to Knee/Incline Push-Ups to avoid strain."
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
