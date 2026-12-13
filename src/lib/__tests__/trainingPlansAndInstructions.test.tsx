import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppProvider } from "@/components/AppProvider";
import { CategoryDetailView } from "@/components/CategoryDetailView";
import { TrainingPlansView } from "@/components/TrainingPlansView";
import { PUSHUP_CATEGORIES } from "@/lib/pushup/categories";
import { WorkoutSessionDTO } from "@/lib/pushup/gamification";
import {
  BUILTIN_TRAINING_PLANS,
  FEATURED_CHEST_PLAN_ID,
  getTrainingPlanById,
} from "@/lib/training/plans";
import {
  computePlanMuscleVolume,
  computeSlotPrescription,
  resolveActiveWeek,
} from "@/lib/training/progressionEngine";
import {
  buildTempoSteps,
  normalizeTempo,
  parseTempo,
  tempoStepAt,
  timeUnderTensionSec,
} from "@/lib/training/tempo";
import { createDefaultTrainingState } from "@/lib/training/plans";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/plans",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

function makeMockSession(
  overrides: Partial<WorkoutSessionDTO> = {}
): WorkoutSessionDTO {
  return {
    id: `sess-${Math.random().toString(36).slice(2, 8)}`,
    startedAt: "2026-12-10T09:00:00.000Z",
    endedAt: "2026-12-10T09:20:00.000Z",
    verifiedReps: 36,
    rejectedReps: 0,
    avgFormQuality: 91,
    xpEarned: 400,
    primaryCategory: "decline",
    categoryBreakdown: { decline: 36 },
    reps: [],
    source: "camera",
    ...overrides,
  };
}

describe("Exercise Instructions, Tempo & Chest Training Plan Engine", () => {
  it("provides complete 5-step instructions, breathing cues, tempo, rest, and muscle weights for all 10 categories", () => {
    expect(PUSHUP_CATEGORIES).toHaveLength(10);
    for (const cat of PUSHUP_CATEGORIES) {
      expect(cat.steps.length).toBeGreaterThanOrEqual(5);
      expect(cat.breathingCue.length).toBeGreaterThan(15);
      expect(normalizeTempo(cat.recommendedTempo)).not.toBeNull();
      expect(cat.recommendedRestSec).toBeGreaterThanOrEqual(45);
      expect(Object.keys(cat.muscleWeights).length).toBeGreaterThanOrEqual(4);
    }
  });

  it("normalizes, parses, and steps through 4-digit tempo scripts accurately", () => {
    expect(normalizeTempo("3110")).toBe("3-1-1-0");
    expect(normalizeTempo("2/0/x/1")).toBe("2-0-X-1");
    expect(normalizeTempo("0000")).toBeNull();

    const parsed = parseTempo("2-0-X-1");
    expect(parsed).toEqual({
      normalized: "2-0-X-1",
      down: 2,
      bottom: 0,
      up: 1,
      top: 1,
      explosivePhases: ["up"],
    });

    expect(timeUnderTensionSec("3-1-1-0", 10)).toBe(50);
    const steps = buildTempoSteps("3-1-1-0", 2);
    expect(steps).toHaveLength(6); // 3 non-zero phases * 2 reps
    const mid = tempoStepAt(steps, 3.2);
    expect(mid.done).toBe(false);
    if (!mid.done) {
      expect(mid.step.phase).toBe("bottom");
      expect(mid.step.rep).toBe(1);
    }
    expect(tempoStepAt(steps, 12).done).toBe(true);
  });

  it("defines the complete 4-week structured Chest Workout Plan with 4 training days, rest days, and Week 4 deload", () => {
    const chestPlan = getTrainingPlanById(FEATURED_CHEST_PLAN_ID);
    expect(chestPlan).not.toBeNull();
    expect(chestPlan!.days).toHaveLength(7);
    const trainingDays = chestPlan!.days.filter((d) => !d.isRestDay);
    const restDays = chestPlan!.days.filter((d) => d.isRestDay);
    expect(trainingDays).toHaveLength(4);
    expect(restDays).toHaveLength(3);
    expect(chestPlan!.weeks[3].isDeload).toBe(true);

    const volume = computePlanMuscleVolume(chestPlan!);
    expect(volume.mid_chest).toBeGreaterThan(10);
    expect(volume.upper_chest).toBeGreaterThan(8);
    expect(volume.lower_chest).toBeGreaterThan(5);
    expect(volume.triceps).toBeGreaterThan(6);
    expect(BUILTIN_TRAINING_PLANS.length).toBeGreaterThanOrEqual(3);
  });

  it("applies form-gated progression, density rest reductions, skill ladder readiness, and deload set scaling", () => {
    const chestPlan = getTrainingPlanById(FEATURED_CHEST_PLAN_ID)!;
    const declineSlot = chestPlan.days[0].exercises[1]; // 4 sets x 8-12 reps, 120s rest, double
    const week1 = chestPlan.weeks[0];
    const deloadWeek = chestPlan.weeks[3];

    // 1. Baseline when no history exists
    const baseRx = computeSlotPrescription(declineSlot, week1, []);
    expect(baseRx.kind).toBe("baseline");
    expect(baseRx.targetSets).toBe(4);
    expect(baseRx.targetReps).toBe(8);

    // 2. Advances reps when previous session had clean >= 75% form
    const cleanSessions = [
      makeMockSession({
        primaryCategory: "decline",
        categoryBreakdown: { decline: 36 }, // 9 reps/set avg
        avgFormQuality: 90,
        rejectedReps: 0,
      }),
    ];
    const advRx = computeSlotPrescription(declineSlot, week1, cleanSessions);
    expect(advRx.kind).toBe("advance_reps");
    expect(advRx.targetReps).toBe(10);

    // 3. Holds target when form quality < 75% (Form-integrity safeguard)
    const sloppySessions = [
      makeMockSession({
        primaryCategory: "decline",
        categoryBreakdown: { decline: 40 },
        avgFormQuality: 64,
        rejectedReps: 4,
      }),
    ];
    const holdRx = computeSlotPrescription(declineSlot, week1, sloppySessions);
    expect(holdRx.kind).toBe("hold_form");

    // 4. Deload week scales working sets by ~60% (4 -> 2 sets)
    const deloadRx = computeSlotPrescription(declineSlot, deloadWeek, cleanSessions);
    expect(deloadRx.kind).toBe("deload");
    expect(deloadRx.targetSets).toBe(2);

    // 5. Density progression reduces rest period cleanly down to floor
    const closeSlot = chestPlan.days[4].exercises[2]; // narrow density 3x10-15, rest 75, min 45
    const narrowSessions = [
      makeMockSession({
        primaryCategory: "narrow",
        categoryBreakdown: { narrow: 36 },
        avgFormQuality: 88,
      }),
      makeMockSession({
        id: "sess-narrow-2",
        primaryCategory: "narrow",
        categoryBreakdown: { narrow: 38 },
        avgFormQuality: 90,
      }),
    ];
    const densityRx = computeSlotPrescription(closeSlot, week1, narrowSessions);
    expect(densityRx.kind).toBe("tighten_rest");
    expect(densityRx.targetRestSec).toBe(45);

    // 6. Skill ladder flags readiness when rep ceiling is mastered
    const archerSlot = chestPlan.days[2].exercises[2]; // archer 3x6-10 skill_ladder
    const archerMastered = [
      makeMockSession({
        primaryCategory: "archer",
        categoryBreakdown: { archer: 30 }, // 10 reps/set avg
        avgFormQuality: 92,
      }),
    ];
    const ladderRx = computeSlotPrescription(archerSlot, week1, archerMastered);
    expect(ladderRx.kind).toBe("ladder_ready");
    expect(ladderRx.readyForVariation).toBe("explosive");

    // 7. Week resolver handles manual deload overrides
    const state = createDefaultTrainingState();
    state.deloadOverrideWeeks = [1];
    const wkStatus = resolveActiveWeek(chestPlan, state, new Date());
    expect(wkStatus.isDeload).toBe(true);
  });
});

describe("Training Plans & Category Detail UI Integration", () => {
  it("renders TrainingPlansView with Chest Blueprint, opens Form Guide modal, and creates a custom plan", async () => {
    window.localStorage.clear();
    render(
      <AppProvider>
        <TrainingPlansView />
      </AppProvider>
    );

    await waitFor(() => {
      expect(
        screen.getAllByText(/Complete Chest Hypertrophy & Strength Blueprint/i)
          .length
      ).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText(/Weekly Schedule \(Mon–Sun\)/i)).toBeInTheDocument();

    // Open Form Guide modal for one of the previewed exercises
    const guideBtns = screen.getAllByRole("button", {
      name: /View form guide for/i,
    });
    fireEvent.click(guideBtns[0]);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Close exercise guide/i }));

    // Toggle custom plan builder and create a custom plan
    const builderBtn = screen.getByRole("button", {
      name: /Create Custom Plan/i,
    });
    fireEvent.click(builderBtn);

    const nameInput = screen.getByLabelText(/Plan Name/i);
    fireEvent.change(nameInput, { target: { value: "Upper Chest Blitz" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Save & Activate Custom Plan/i })
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Upper Chest Blitz/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders enriched CategoryDetailView with 5-step instructions, muscle diagram, and skill ladder", async () => {
    render(
      <AppProvider>
        <CategoryDetailView slug="decline" />
      </AppProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Step-by-Step Form Instructions/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Target Muscle Activation Profile/i)).toBeInTheDocument();
    expect(screen.getByText(/Push-Up Skill Ladder/i)).toBeInTheDocument();
    expect(screen.getByText(/Interactive Form Demonstration/i)).toBeInTheDocument();
  });
});
