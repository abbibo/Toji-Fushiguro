/**
 * Four-digit lifting tempo helper adapted for bodyweight push-up pacing:
 * e.g. "3-1-1-0" = 3s lowering (eccentric), 1s bottom pause, 1s press (concentric), 0s top pause.
 * "X" denotes maximum explosive concentric speed (counted as 1s in cue timing).
 */

export const TEMPO_PHASES = ["down", "bottom", "up", "top"] as const;
export type TempoPhase = (typeof TEMPO_PHASES)[number];

export const TEMPO_PHASE_LABELS: Record<TempoPhase, string> = {
  down: "Lower",
  bottom: "Pause",
  up: "Press",
  top: "Lockout",
};

export const TEMPO_PHASE_FREQ: Record<TempoPhase, number> = {
  down: 523,
  bottom: 659,
  up: 880,
  top: 659,
};

export const EXPLOSIVE_SEC = 1;
const DIGIT_RE = /^(?:[0-9]|x)$/i;

export interface ParsedTempo {
  normalized: string;
  down: number;
  bottom: number;
  up: number;
  top: number;
  explosivePhases: TempoPhase[];
}

export interface TempoCueStep {
  rep: number;
  phase: TempoPhase;
  atSec: number;
  sec: number;
}

export function normalizeTempo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parts = /^[0-9xX]{4}$/.test(trimmed)
    ? trimmed.split("")
    : trimmed.split(/\s*[-/.:,\s]\s*/);

  if (parts.length !== 4 || !parts.every((p) => DIGIT_RE.test(p))) {
    return null;
  }

  const upper = parts.map((p) => p.toUpperCase());
  if (upper.every((p) => p === "0")) return null;
  return upper.join("-");
}

export function parseTempo(raw: string | null | undefined): ParsedTempo | null {
  const normalized = normalizeTempo(raw);
  if (!normalized) return null;

  const parts = normalized.split("-");
  const explosivePhases: TempoPhase[] = [];
  const values: Record<TempoPhase, number> = {
    down: 0,
    bottom: 0,
    up: 0,
    top: 0,
  };

  TEMPO_PHASES.forEach((phase, idx) => {
    if (parts[idx] === "X") {
      values[phase] = EXPLOSIVE_SEC;
      explosivePhases.push(phase);
    } else {
      values[phase] = Number(parts[idx]);
    }
  });

  return {
    normalized,
    ...values,
    explosivePhases,
  };
}

export function tempoRepSeconds(raw: string | null | undefined): number {
  const parsed = parseTempo(raw);
  if (!parsed) return 0;
  return parsed.down + parsed.bottom + parsed.up + parsed.top;
}

export function timeUnderTensionSec(
  raw: string | null | undefined,
  reps: number
): number {
  const cleanReps = Math.max(0, Math.round(reps));
  return cleanReps > 0 ? tempoRepSeconds(raw) * cleanReps : 0;
}

export function buildTempoSteps(
  raw: string | null | undefined,
  reps: number
): TempoCueStep[] {
  const parsed = parseTempo(raw);
  const count = Math.min(50, Math.max(0, Math.round(reps)));
  if (!parsed || count === 0) return [];

  const steps: TempoCueStep[] = [];
  let cursor = 0;
  for (let rep = 1; rep <= count; rep++) {
    for (const phase of TEMPO_PHASES) {
      const sec = parsed[phase];
      if (sec <= 0) continue;
      steps.push({ rep, phase, atSec: cursor, sec });
      cursor += sec;
    }
  }
  return steps;
}

export function tempoStepAt(
  steps: ReadonlyArray<TempoCueStep>,
  elapsedSec: number
):
  | { done: true }
  | { done: false; index: number; step: TempoCueStep; secondsLeft: number } {
  if (steps.length === 0) return { done: true };
  const last = steps[steps.length - 1];
  if (elapsedSec >= last.atSec + last.sec) return { done: true };

  let i = 0;
  while (i + 1 < steps.length && steps[i + 1].atSec <= elapsedSec) {
    i++;
  }
  const step = steps[i];
  const secondsLeft = Math.max(
    1,
    Math.ceil(step.atSec + step.sec - elapsedSec - 1e-6)
  );
  return { done: false, index: i, step, secondsLeft };
}
