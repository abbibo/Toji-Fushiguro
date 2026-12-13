/**
 * Adaptive One-Euro Filter for real-time 2D/3D pose landmark smoothing.
 * Suppresses static jitter while adapting cutoff upward during fast eccentric,
 * concentric, or explosive movements, and scales damping smoothly by visibility
 * to prevent sudden teleportation around confidence boundaries.
 */

export class OneEuroScalarFilter {
  private prevRaw: number | null = null;
  private prevFiltered: number | null = null;
  private prevDeriv: number = 0;
  private prevTimestampSec: number | null = null;

  constructor(
    private readonly minCutoff: number = 1.6,
    private readonly beta: number = 0.08,
    private readonly dCutoff: number = 1.0
  ) {}

  private alpha(cutoffHz: number, dtSec: number): number {
    const tau = 1 / (2 * Math.PI * Math.max(cutoffHz, 1e-4));
    return 1 / (1 + tau / Math.max(dtSec, 1e-4));
  }

  public filter(
    value: number,
    timestampMs: number,
    cutoffScale = 1.0
  ): number {
    const tSec = timestampMs / 1000;
    if (
      this.prevFiltered === null ||
      this.prevRaw === null ||
      this.prevTimestampSec === null
    ) {
      this.prevRaw = value;
      this.prevFiltered = value;
      this.prevDeriv = 0;
      this.prevTimestampSec = tSec;
      return value;
    }

    const dtSec = Math.max(tSec - this.prevTimestampSec, 1 / 120);
    if (dtSec > 2.0) {
      this.prevRaw = value;
      this.prevFiltered = value;
      this.prevDeriv = 0;
      this.prevTimestampSec = tSec;
      return value;
    }

    const rawDeriv = (value - this.prevRaw) / dtSec;
    const edAlpha = this.alpha(this.dCutoff, dtSec);
    const filteredDeriv =
      edAlpha * rawDeriv + (1 - edAlpha) * this.prevDeriv;

    const scaledMinCutoff = this.minCutoff * Math.max(0.25, cutoffScale);
    const cutoff = scaledMinCutoff + this.beta * Math.abs(filteredDeriv);
    const xAlpha = this.alpha(cutoff, dtSec);
    const filtered = xAlpha * value + (1 - xAlpha) * this.prevFiltered;

    this.prevRaw = value;
    this.prevFiltered = filtered;
    this.prevDeriv = filteredDeriv;
    this.prevTimestampSec = tSec;
    return filtered;
  }

  public reset(): void {
    this.prevRaw = null;
    this.prevFiltered = null;
    this.prevDeriv = 0;
    this.prevTimestampSec = null;
  }
}

interface LandmarkChannel {
  x: OneEuroScalarFilter;
  y: OneEuroScalarFilter;
  z: OneEuroScalarFilter;
  lastValidX: number;
  lastValidY: number;
  lastValidZ: number;
  lastValidTimestampMs: number;
  hasValid: boolean;
}

export class PoseLandmarkSmoother {
  private channels: LandmarkChannel[] = [];

  constructor(
    private readonly landmarkCount: number = 33,
    private readonly minCutoff: number = 1.6,
    private readonly beta: number = 0.08
  ) {
    this.initChannels();
  }

  private initChannels(): void {
    this.channels = Array.from({ length: this.landmarkCount }, () => ({
      x: new OneEuroScalarFilter(this.minCutoff, this.beta),
      y: new OneEuroScalarFilter(this.minCutoff, this.beta),
      z: new OneEuroScalarFilter(this.minCutoff, this.beta * 0.6),
      lastValidX: 0,
      lastValidY: 0,
      lastValidZ: 0,
      lastValidTimestampMs: 0,
      hasValid: false,
    }));
  }

  public reset(): void {
    for (const ch of this.channels) {
      ch.x.reset();
      ch.y.reset();
      ch.z.reset();
      ch.hasValid = false;
      ch.lastValidTimestampMs = 0;
    }
  }

  public smooth(
    raw: ReadonlyArray<{
      x: number;
      y: number;
      z: number;
      visibility?: number;
      presence?: number;
    }>,
    timestampMs: number,
    visibilityThreshold: number,
    occlusionGraceMs: number
  ) {
    // Hard dropout cutoff below which we rely purely on occlusion interpolation
    const hardDropoutFloor = Math.min(0.22, visibilityThreshold * 0.5);

    return Array.from({ length: this.landmarkCount }, (_, index) => {
      const ch = this.channels[index];
      const item = raw[index];

      if (!item || !Number.isFinite(item.x) || !Number.isFinite(item.y)) {
        return {
          index,
          x: ch.hasValid ? ch.lastValidX : 0,
          y: ch.hasValid ? ch.lastValidY : 0,
          z: ch.hasValid ? ch.lastValidZ : 0,
          visibility: 0,
          presence: 0,
          isInterpolated: true,
        };
      }

      const visibility = item.visibility ?? 1;
      const presence = item.presence ?? 1;
      const isVisible = visibility >= visibilityThreshold && presence >= 0.3;
      const isLowVisContinuous =
        !isVisible && visibility >= hardDropoutFloor && presence >= 0.25;

      if (isVisible || isLowVisContinuous) {
        // Scale cutoff down smoothly for low-visibility frames instead of binary snapping
        const cutoffScale = isVisible ? 1.0 : 0.42;
        const sx = ch.x.filter(item.x, timestampMs, cutoffScale);
        const sy = ch.y.filter(item.y, timestampMs, cutoffScale);
        const sz = ch.z.filter(item.z, timestampMs, cutoffScale);
        if (isVisible) {
          ch.lastValidX = sx;
          ch.lastValidY = sy;
          ch.lastValidZ = sz;
          ch.lastValidTimestampMs = timestampMs;
          ch.hasValid = true;
        }
        return {
          index,
          x: sx,
          y: sy,
          z: sz,
          visibility,
          presence,
          isInterpolated: false,
        };
      }

      // Complete dropout/occlusion within grace window: hold last valid smoothed joint
      if (
        ch.hasValid &&
        timestampMs - ch.lastValidTimestampMs <= occlusionGraceMs
      ) {
        const decay =
          1 -
          (timestampMs - ch.lastValidTimestampMs) /
            Math.max(occlusionGraceMs, 1);
        return {
          index,
          x: ch.lastValidX,
          y: ch.lastValidY,
          z: ch.lastValidZ,
          visibility: Math.max(visibility, visibilityThreshold * 0.85 * decay),
          presence,
          isInterpolated: true,
        };
      }

      // Expired occlusion: continue filtering toward incoming raw value (no abrupt snap)
      const sx = ch.x.filter(item.x, timestampMs, 0.35);
      const sy = ch.y.filter(item.y, timestampMs, 0.35);
      const sz = ch.z.filter(item.z, timestampMs, 0.35);
      return {
        index,
        x: sx,
        y: sy,
        z: sz,
        visibility,
        presence,
        isInterpolated: false,
      };
    });
  }
}
