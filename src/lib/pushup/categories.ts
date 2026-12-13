import type { SimulationPreset } from "../vision/poseSimulator";

export type PushUpCategorySlug =
  | "standard"
  | "wide"
  | "narrow"
  | "diamond"
  | "incline"
  | "decline"
  | "knee"
  | "archer"
  | "pike"
  | "explosive";

export type MuscleRegionSlug =
  | "upper_chest"
  | "mid_chest"
  | "lower_chest"
  | "front_delts"
  | "triceps"
  | "serratus"
  | "core";

export const MUSCLE_REGION_LABELS: Record<MuscleRegionSlug, string> = {
  upper_chest: "Upper Chest (Clavicular)",
  mid_chest: "Mid Chest (Sternal)",
  lower_chest: "Lower Chest (Costal)",
  front_delts: "Anterior Deltoids",
  triceps: "Triceps Brachii",
  serratus: "Serratus Anterior",
  core: "Core & Anti-Extension",
};

export interface CategoryBiomechanicalRules {
  bottomMaxElbowAngleDeg: number;
  lockoutMinElbowAngleDeg: number;
  startTriggerElbowAngleDeg: number;
  minPlankAlignmentDeg: number;
  warnPlankAlignmentDeg: number;
  maxPlankAlignmentDeg: number;
  maxShoulderFlareDeg: number;
  maxWristDriftNorm: number;
  allowElevatedHips: boolean;
  allowBentKnees: boolean;
  minRepDurationMs: number;
  minQualityScoreToCount: number;
}

export interface PushUpCategorySpec {
  slug: PushUpCategorySlug;
  name: string;
  shortName: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  difficultyLabel: "Foundational" | "Intermediate" | "Advanced" | "Elite";
  xpMultiplier: number;
  accentHex: string;
  targetMuscles: string[];
  optimalCameraAngle: string;
  description: string;
  equipmentRequired: string;
  steps: string[];
  breathingCue: string;
  recommendedTempo: string;
  recommendedRestSec: number;
  muscleWeights: Partial<Record<MuscleRegionSlug, number>>;
  easierVariationSlug: PushUpCategorySlug | null;
  harderVariationSlug: PushUpCategorySlug | null;
  simulationPreset: SimulationPreset;
  keyDetectionSignals: string[];
  coachingTips: string[];
  commonMistakes: string[];
  rules: CategoryBiomechanicalRules;
}

export const PUSHUP_CATEGORIES: PushUpCategorySpec[] = [
  {
    slug: "standard",
    name: "Standard Push-Up",
    shortName: "Standard",
    difficulty: 2,
    difficultyLabel: "Foundational",
    xpMultiplier: 1.0,
    accentHex: "#10B981",
    targetMuscles: ["Pectoralis Major", "Anterior Deltoids", "Triceps", "Core"],
    optimalCameraAngle: "45° Front-Side Angle",
    description:
      "Hands slightly wider than shoulder width, body rigid from crown to heels, descending until elbows pass 95° before pressing to full lockout.",
    equipmentRequired: "Bodyweight (Floor)",
    steps: [
      "Place your hands just outside shoulder width with fingers spread and middle fingers pointing forward.",
      "Extend your legs behind you and squeeze your glutes and abs to lock a straight shoulder-hip-ankle plank.",
      "Lower your chest toward the floor over 2-3 seconds while tracking elbows at roughly 45 degrees from your ribs.",
      "Pause briefly with elbows bent at 90 degrees or deeper and chest hovering above the floor without resting.",
      "Drive evenly through your palms to full elbow lockout while maintaining rib-to-pelvis core tension.",
    ],
    breathingCue: "Inhale steadily during the descent; exhale forcefully through the press to lockout.",
    recommendedTempo: "2-1-1-0",
    recommendedRestSec: 90,
    muscleWeights: {
      mid_chest: 1.0,
      upper_chest: 0.65,
      lower_chest: 0.65,
      front_delts: 0.6,
      triceps: 0.6,
      serratus: 0.4,
      core: 0.55,
    },
    easierVariationSlug: "knee",
    harderVariationSlug: "wide",
    simulationPreset: "standard_clean",
    keyDetectionSignals: [
      "Hand-to-shoulder width ratio 0.95–1.45",
      "Near-horizontal torso pitch (-11° to +13°)",
      "Straight knees (>150°) and symmetric elbow flexion",
    ],
    coachingTips: [
      "Brace your glutes and abs before initiating descent.",
      "Track elbows roughly 45° from your ribcage rather than flaring to 90°.",
      "Pause briefly near chest level without collapsing into the floor.",
    ],
    commonMistakes: [
      "Hips sagging below shoulder-ankle line",
      "Stopping at half depth (~115° elbow angle)",
      "Cutting off top lockout short of 160°",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 118,
      lockoutMinElbowAngleDeg: 148,
      startTriggerElbowAngleDeg: 138,
      minPlankAlignmentDeg: 138,
      warnPlankAlignmentDeg: 155,
      maxPlankAlignmentDeg: 215,
      maxShoulderFlareDeg: 78,
      maxWristDriftNorm: 0.24,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 320,
      minQualityScoreToCount: 45,
    },
  },
  {
    slug: "wide",
    name: "Wide Push-Up",
    shortName: "Wide",
    difficulty: 2,
    difficultyLabel: "Intermediate",
    xpMultiplier: 1.1,
    accentHex: "#06B6D4",
    targetMuscles: ["Outer Pectorals", "Anterior Deltoids", "Serratus Anterior"],
    optimalCameraAngle: "45° Front-Side or Front Angle",
    description:
      "Hands placed significantly wider than shoulder width (>1.48x), shifting mechanical load onto the outer chest while demanding strict scapular control.",
    equipmentRequired: "Bodyweight (Floor)",
    steps: [
      "Set your hands roughly 1.5x shoulder width apart, turning palms slightly outward to reduce wrist and shoulder stress.",
      "Brace your core and glutes in a rigid straight-body plank before bending the elbows.",
      "Lower your chest smoothly toward the floor, feeling a deep stretch across the outer pectoral fibers.",
      "Hold briefly at bottom depth (elbow angle under 98 degrees) without letting your shoulders shrug toward your ears.",
      "Press smoothly back to full elbow extension while thinking about squeezing your biceps inward across your chest.",
    ],
    breathingCue: "Inhale deeply as your chest opens into the stretch; exhale as you drive upward.",
    recommendedTempo: "3-1-1-0",
    recommendedRestSec: 90,
    muscleWeights: {
      mid_chest: 1.0,
      lower_chest: 0.7,
      upper_chest: 0.6,
      front_delts: 0.65,
      serratus: 0.5,
      triceps: 0.35,
      core: 0.5,
    },
    easierVariationSlug: "standard",
    harderVariationSlug: "archer",
    simulationPreset: "wide_clean",
    keyDetectionSignals: [
      "Hand-to-shoulder width ratio > 1.48",
      "Symmetric bilateral elbow flexion",
      "Horizontal straight-body plank line",
    ],
    coachingTips: [
      "Keep wrists rotated slightly outward to protect shoulder capsules.",
      "Avoid shrugging shoulders toward your ears at the bottom.",
    ],
    commonMistakes: [
      "Excessive elbow flare beyond 78° abduction",
      "Shortening range of motion due to wider stance",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 120,
      lockoutMinElbowAngleDeg: 148,
      startTriggerElbowAngleDeg: 138,
      minPlankAlignmentDeg: 138,
      warnPlankAlignmentDeg: 155,
      maxPlankAlignmentDeg: 215,
      maxShoulderFlareDeg: 84,
      maxWristDriftNorm: 0.30,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 320,
      minQualityScoreToCount: 45,
    },
  },
  {
    slug: "narrow",
    name: "Narrow / Close-Grip Push-Up",
    shortName: "Close-Grip",
    difficulty: 3,
    difficultyLabel: "Intermediate",
    xpMultiplier: 1.2,
    accentHex: "#3B82F6",
    targetMuscles: ["Triceps Brachii", "Inner Chest", "Anterior Deltoids"],
    optimalCameraAngle: "45° Front-Side Angle",
    description:
      "Hands positioned inside shoulder width with elbows tucked tightly against the ribs to maximize triceps recruitment.",
    equipmentRequired: "Bodyweight (Floor)",
    steps: [
      "Place your palms directly beneath or slightly inside shoulder width with thumbs framing your lower ribcage.",
      "Lock your hips and knees into a tight high plank with shoulder blades depressed away from your ears.",
      "Shift slightly forward as you lower so your forearms stay nearly vertical and elbows graze your sides.",
      "Reach full bottom depth with upper arms parallel to your torso and inner chest engaged.",
      "Extend through the triceps to full top lockout without letting your hips sag or elbows flare outward.",
    ],
    breathingCue: "Inhale on the controlled descent; exhale sharply while extending the elbows to lockout.",
    recommendedTempo: "2-1-1-0",
    recommendedRestSec: 90,
    muscleWeights: {
      triceps: 1.0,
      mid_chest: 0.85,
      upper_chest: 0.55,
      front_delts: 0.65,
      core: 0.55,
    },
    easierVariationSlug: "standard",
    harderVariationSlug: "diamond",
    simulationPreset: "close_clean",
    keyDetectionSignals: [
      "Hand-to-shoulder width ratio 0.52–0.92",
      "Tight shoulder-elbow tuck (< 38° abduction)",
      "Horizontal plank orientation",
    ],
    coachingTips: [
      "Keep forearms vertical as your torso lowers forward slightly.",
      "Squeeze elbows inward toward your lats during the press.",
    ],
    commonMistakes: [
      "Flaring elbows wide outward during fatigue",
      "Piking hips up to reduce triceps load",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 118,
      lockoutMinElbowAngleDeg: 148,
      startTriggerElbowAngleDeg: 138,
      minPlankAlignmentDeg: 138,
      warnPlankAlignmentDeg: 155,
      maxPlankAlignmentDeg: 215,
      maxShoulderFlareDeg: 64,
      maxWristDriftNorm: 0.22,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 320,
      minQualityScoreToCount: 45,
    },
  },
  {
    slug: "diamond",
    name: "Diamond Push-Up",
    shortName: "Diamond",
    difficulty: 4,
    difficultyLabel: "Advanced",
    xpMultiplier: 1.4,
    accentHex: "#8B5CF6",
    targetMuscles: ["Triceps Lateral & Long Heads", "Inner Pectorals", "Core"],
    optimalCameraAngle: "45° Front-Side or Front Angle",
    description:
      "Hands brought together beneath the sternum forming a narrow triangle/diamond base, creating extreme triceps torque and core anti-rotation demand.",
    equipmentRequired: "Bodyweight (Floor)",
    steps: [
      "Position your hands together under your sternum so thumbs and index fingers touch to form a triangle.",
      "Set feet at shoulder width for lateral stability and brace your abs and glutes tightly.",
      "Lower your sternum straight down toward your thumbs while keeping elbows tucked back at roughly 30-40 degrees.",
      "Pause just above your hands at full depth without collapsing your chest or flaring your elbows.",
      "Press evenly through both palms until both arms reach complete lockout, squeezing inner chest and triceps.",
    ],
    breathingCue: "Inhale down to the sternum pause; exhale through the demanding triceps lockout.",
    recommendedTempo: "3-1-1-0",
    recommendedRestSec: 120,
    muscleWeights: {
      triceps: 1.0,
      mid_chest: 0.9,
      upper_chest: 0.6,
      front_delts: 0.6,
      core: 0.65,
    },
    easierVariationSlug: "narrow",
    harderVariationSlug: "explosive",
    simulationPreset: "diamond_clean",
    keyDetectionSignals: [
      "Hand-to-shoulder width ratio < 0.52",
      "Symmetric deep elbow flexion",
      "Wrists centered below chest midline",
    ],
    coachingTips: [
      "Keep elbows tracking back alongside your ribs rather than straight out.",
      "Widen feet slightly if balance feels unstable.",
    ],
    commonMistakes: [
      "Lowering forehead toward hands instead of sternum",
      "Allowing elbows to flare out past 50°",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 118,
      lockoutMinElbowAngleDeg: 148,
      startTriggerElbowAngleDeg: 138,
      minPlankAlignmentDeg: 138,
      warnPlankAlignmentDeg: 155,
      maxPlankAlignmentDeg: 215,
      maxShoulderFlareDeg: 68,
      maxWristDriftNorm: 0.24,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 340,
      minQualityScoreToCount: 45,
    },
  },
  {
    slug: "incline",
    name: "Incline Push-Up",
    shortName: "Incline",
    difficulty: 1,
    difficultyLabel: "Foundational",
    xpMultiplier: 0.8,
    accentHex: "#14B8A6",
    targetMuscles: ["Lower Pectorals", "Anterior Deltoids", "Triceps"],
    optimalCameraAngle: "Side or 45° Angle",
    description:
      "Hands elevated on a bench, box, or sturdy edge so the torso angles upward (+15° to +48°), reducing bodyweight resistance while practicing strict plank mechanics.",
    equipmentRequired: "Bodyweight + Elevated Bench or Sturdy Box",
    steps: [
      "Grip a stable elevated bench, box, or counter edge slightly wider than shoulder width.",
      "Step your feet back on the balls of your feet until your torso forms a clean +15 to +45 degree upward line.",
      "Brace your core and keep your neck neutral so your chest leads the movement rather than your chin.",
      "Lower your lower chest smoothly to the bench edge while keeping elbows tucked at 45 degrees.",
      "Press back to full straight-arm lockout while maintaining a completely rigid plank line.",
    ],
    breathingCue: "Inhale as you bring your lower chest toward the edge; exhale cleanly as you push away.",
    recommendedTempo: "2-1-1-0",
    recommendedRestSec: 60,
    muscleWeights: {
      lower_chest: 1.0,
      mid_chest: 0.85,
      front_delts: 0.5,
      triceps: 0.5,
      core: 0.45,
    },
    easierVariationSlug: null,
    harderVariationSlug: "knee",
    simulationPreset: "incline_clean",
    keyDetectionSignals: [
      "Positive torso pitch (+15° to +48°)",
      "Shoulders clearly higher than ankles",
      "Straight shoulder-hip-ankle alignment",
    ],
    coachingTips: [
      "Lower your chest directly toward the edge of the elevated surface.",
      "Maintain a straight rigid line from heels to neck without bending at the waist.",
    ],
    commonMistakes: [
      "Bending neck forward to touch the bench prematurely",
      "Hips sagging toward the bench",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 120,
      lockoutMinElbowAngleDeg: 146,
      startTriggerElbowAngleDeg: 137,
      minPlankAlignmentDeg: 138,
      warnPlankAlignmentDeg: 155,
      maxPlankAlignmentDeg: 215,
      maxShoulderFlareDeg: 78,
      maxWristDriftNorm: 0.28,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 320,
      minQualityScoreToCount: 45,
    },
  },
  {
    slug: "decline",
    name: "Decline Push-Up",
    shortName: "Decline",
    difficulty: 3,
    difficultyLabel: "Intermediate",
    xpMultiplier: 1.35,
    accentHex: "#F59E0B",
    targetMuscles: ["Upper Clavicular Chest", "Anterior Deltoids", "Core"],
    optimalCameraAngle: "Side or 45° Angle",
    description:
      "Feet elevated above hands (negative torso pitch -12° to -40°), placing greater percentage of bodyweight on the upper chest and front shoulders.",
    equipmentRequired: "Bodyweight + Bench, Step, or Box for Feet",
    steps: [
      "Place your hands firmly on the floor slightly wider than shoulder width and walk your toes onto a stable bench or box.",
      "Engage your abs and glutes aggressively so your lower back does not arch under the shifted load.",
      "Lower your upper chest smoothly toward the floor between your hands over 2-3 seconds.",
      "Pause briefly near the floor with elbows bent past 95 degrees and shoulders packed down.",
      "Drive powerfully through the floor to full elbow lockout while keeping your body in one straight angled line.",
    ],
    breathingCue: "Inhale during the controlled 3-second eccentric; exhale forcefully on the press.",
    recommendedTempo: "3-1-1-0",
    recommendedRestSec: 120,
    muscleWeights: {
      upper_chest: 1.0,
      mid_chest: 0.8,
      front_delts: 0.85,
      triceps: 0.6,
      serratus: 0.45,
      core: 0.6,
    },
    easierVariationSlug: "standard",
    harderVariationSlug: "pike",
    simulationPreset: "decline_clean",
    keyDetectionSignals: [
      "Negative torso pitch (-12° to -40°)",
      "Ankles visually elevated above shoulders",
      "Rigid plank alignment",
    ],
    coachingTips: [
      "Avoid arching your lower back under the extra upper-body load.",
      "Control the eccentric phase for 1.5–2 seconds.",
    ],
    commonMistakes: [
      "Lumbar hyperextension / hip sag",
      "Cutting off depth before upper arms reach parallel",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 118,
      lockoutMinElbowAngleDeg: 148,
      startTriggerElbowAngleDeg: 138,
      minPlankAlignmentDeg: 138,
      warnPlankAlignmentDeg: 155,
      maxPlankAlignmentDeg: 215,
      maxShoulderFlareDeg: 78,
      maxWristDriftNorm: 0.26,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 320,
      minQualityScoreToCount: 45,
    },
  },
  {
    slug: "knee",
    name: "Knee Push-Up",
    shortName: "Knee",
    difficulty: 1,
    difficultyLabel: "Foundational",
    xpMultiplier: 0.7,
    accentHex: "#22C55E",
    targetMuscles: ["Pectoralis Major", "Triceps", "Core Stability"],
    optimalCameraAngle: "Side or 45° Angle",
    description:
      "Performed from knees with a straight torso-to-thigh plank line, building full range-of-motion strength before transitioning to toes.",
    equipmentRequired: "Bodyweight (Floor / Mat)",
    steps: [
      "Kneel on a mat and walk your hands forward until your shoulders stack directly over your wrists.",
      "Shift your hips forward so your shoulders, hips, and knees form one straight diagonal plank line.",
      "Tuck your elbows at 45 degrees and lower your chest all the way toward the floor.",
      "Pause briefly at bottom depth with your core still braced and lower back neutral.",
      "Press through both palms to full arm lockout without pushing your hips backward.",
    ],
    breathingCue: "Inhale during the slow lower; exhale steadily as you press to straight arms.",
    recommendedTempo: "2-1-1-0",
    recommendedRestSec: 60,
    muscleWeights: {
      mid_chest: 0.95,
      lower_chest: 0.65,
      front_delts: 0.55,
      triceps: 0.55,
      core: 0.4,
    },
    easierVariationSlug: "incline",
    harderVariationSlug: "standard",
    simulationPreset: "knee_clean",
    keyDetectionSignals: [
      "Knee flexion angle < 132° with knees anchored low",
      "Straight shoulder-hip-knee line (> 156°)",
    ],
    coachingTips: [
      "Drive your hips forward with your chest rather than leaving your hips behind.",
      "Aim for full chest depth before progressing to Standard Push-Ups.",
    ],
    commonMistakes: [
      "Flexing hips at 90° (box push-up instead of knee plank)",
      "Shallow bobbing reps",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 120,
      lockoutMinElbowAngleDeg: 146,
      startTriggerElbowAngleDeg: 137,
      minPlankAlignmentDeg: 138,
      warnPlankAlignmentDeg: 155,
      maxPlankAlignmentDeg: 215,
      maxShoulderFlareDeg: 78,
      maxWristDriftNorm: 0.28,
      allowElevatedHips: false,
      allowBentKnees: true,
      minRepDurationMs: 320,
      minQualityScoreToCount: 45,
    },
  },
  {
    slug: "archer",
    name: "Archer Push-Up",
    shortName: "Archer",
    difficulty: 5,
    difficultyLabel: "Elite",
    xpMultiplier: 1.75,
    accentHex: "#EC4899",
    targetMuscles: ["Unilateral Chest", "Triceps", "Lat Stabilizers", "Obliques"],
    optimalCameraAngle: "45° Front-Side or Front Angle",
    description:
      "Wide stance where one arm bends deeply to carry primary bodyweight while the opposite assisting arm remains nearly straight.",
    equipmentRequired: "Bodyweight (Floor)",
    steps: [
      "Assume a wide push-up plank with hands placed 1.5x to 1.8x shoulder width and fingers angled outward.",
      "Lock your core and square your hips to the floor before initiating the lateral shift.",
      "Bend your working elbow deeply as you shift your chest toward that hand while keeping the opposite arm nearly straight.",
      "Pause at full bottom depth over the working palm without twisting your pelvis.",
      "Drive strongly through the working side to return to center lockout, then alternate sides smoothly.",
    ],
    breathingCue: "Inhale as you shift down into the working side; exhale as you press back to center.",
    recommendedTempo: "3-1-1-0",
    recommendedRestSec: 120,
    muscleWeights: {
      mid_chest: 1.0,
      upper_chest: 0.75,
      front_delts: 0.7,
      triceps: 0.75,
      serratus: 0.55,
      core: 0.75,
    },
    easierVariationSlug: "wide",
    harderVariationSlug: "explosive",
    simulationPreset: "archer_clean",
    keyDetectionSignals: [
      "Wide hand span (> 1.40x shoulder width)",
      "High elbow asymmetry (|leftElbow - rightElbow| > 30° at bottom)",
    ],
    coachingTips: [
      "Keep the assisting arm locked or softly straight while shifting weight laterally.",
      "Avoid twisting hips open during the bottom hold.",
    ],
    commonMistakes: [
      "Bending both arms equally like a normal Wide Push-Up",
      "Hip rotation or sagging",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 118,
      lockoutMinElbowAngleDeg: 146,
      startTriggerElbowAngleDeg: 138,
      minPlankAlignmentDeg: 136,
      warnPlankAlignmentDeg: 152,
      maxPlankAlignmentDeg: 215,
      maxShoulderFlareDeg: 86,
      maxWristDriftNorm: 0.40,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 360,
      minQualityScoreToCount: 45,
    },
  },
  {
    slug: "pike",
    name: "Pike Push-Up",
    shortName: "Pike",
    difficulty: 4,
    difficultyLabel: "Advanced",
    xpMultiplier: 1.5,
    accentHex: "#A855F7",
    targetMuscles: ["Anterior & Medial Deltoids", "Upper Chest", "Triceps"],
    optimalCameraAngle: "Side or 45° Angle",
    description:
      "Inverted V-shape posture with hips elevated high above shoulders, descending head forward/downward to simulate vertical overhead pressing.",
    equipmentRequired: "Bodyweight (Floor)",
    steps: [
      "Start in a downward-dog inverted V position with hands shoulder-width apart and hips pushed high.",
      "Keep your heels light and gaze directed back between your feet to keep your spine aligned.",
      "Bend your elbows backward while shifting your crown slightly forward of your hands toward the floor.",
      "Touch or hover near full bottom depth (90-98 degree elbows) forming a triangle between head and hands.",
      "Press straight up and back through your shoulders until arms reach full overhead lockout.",
    ],
    breathingCue: "Inhale as you lower your head forward toward the triangle point; exhale as you press back.",
    recommendedTempo: "2-1-1-0",
    recommendedRestSec: 90,
    muscleWeights: {
      front_delts: 1.0,
      upper_chest: 0.75,
      triceps: 0.75,
      serratus: 0.65,
      core: 0.45,
    },
    easierVariationSlug: "decline",
    harderVariationSlug: null,
    simulationPreset: "pike_clean",
    keyDetectionSignals: [
      "Hips elevated significantly above shoulders (hipY < shoulderY - 0.07)",
      "V-hinge hip angle between 65° and 130°",
    ],
    coachingTips: [
      "Look between your feet and track your head slightly ahead of your hands at bottom.",
      "Press straight up and back through your shoulders to full lockout.",
    ],
    commonMistakes: [
      "Flaring elbows out sideways instead of back",
      "Collapsing the pike angle into a standard plank mid-rep",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 118,
      lockoutMinElbowAngleDeg: 146,
      startTriggerElbowAngleDeg: 137,
      minPlankAlignmentDeg: 58,
      warnPlankAlignmentDeg: 68,
      maxPlankAlignmentDeg: 148,
      maxShoulderFlareDeg: 76,
      maxWristDriftNorm: 0.30,
      allowElevatedHips: true,
      allowBentKnees: false,
      minRepDurationMs: 340,
      minQualityScoreToCount: 45,
    },
  },
  {
    slug: "explosive",
    name: "Explosive Push-Up",
    shortName: "Explosive",
    difficulty: 5,
    difficultyLabel: "Elite",
    xpMultiplier: 1.85,
    accentHex: "#F43F5E",
    targetMuscles: ["Fast-Twitch Pectorals", "Triceps Power", "Anterior Deltoids"],
    optimalCameraAngle: "45° Front-Side or Side Angle",
    description:
      "Plyometric push-up generating high concentric velocity to propel the chest and hands off the floor (clap or plyo pop) before absorbing safely.",
    equipmentRequired: "Bodyweight (Padded Mat / Floor)",
    steps: [
      "Set up in a solid standard push-up plank with hands stacked beneath shoulders and core braced.",
      "Lower your chest smoothly under control to full bottom depth to load the stretch reflex.",
      "Reverse direction as fast as possible, driving through your palms until your hands lift cleanly off the floor.",
      "Keep your hips and spine rigid in mid-air rather than piking to fake height.",
      "Land with soft, slightly bent elbows to absorb the impact cleanly before resetting for the next explosive rep.",
    ],
    breathingCue: "Inhale on the controlled descent; exhale with an explosive power breath as you launch upward.",
    recommendedTempo: "2-0-X-1",
    recommendedRestSec: 120,
    muscleWeights: {
      mid_chest: 1.0,
      upper_chest: 0.75,
      lower_chest: 0.7,
      front_delts: 0.75,
      triceps: 0.8,
      core: 0.7,
    },
    easierVariationSlug: "diamond",
    harderVariationSlug: null,
    simulationPreset: "explosive_clean",
    keyDetectionSignals: [
      "Concentric vertical shoulder velocity spike (> 0.95 norm/sec)",
      "Transient airborne wrist elevation / top acceleration burst",
    ],
    coachingTips: [
      "Land with soft elbows to absorb impact rather than locking joints violently.",
      "Reset plank tension cleanly between explosive efforts.",
    ],
    commonMistakes: [
      "Performing shallow bouncing mini-hops without real chest depth",
      "Severe lumbar sag when landing",
    ],
    rules: {
      bottomMaxElbowAngleDeg: 122,
      lockoutMinElbowAngleDeg: 146,
      startTriggerElbowAngleDeg: 138,
      minPlankAlignmentDeg: 136,
      warnPlankAlignmentDeg: 152,
      maxPlankAlignmentDeg: 215,
      maxShoulderFlareDeg: 82,
      maxWristDriftNorm: 0.28,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 280,
      minQualityScoreToCount: 45,
    },
  },
];

export const CATEGORY_BY_SLUG: Record<PushUpCategorySlug, PushUpCategorySpec> =
  PUSHUP_CATEGORIES.reduce(
    (acc, cat) => {
      acc[cat.slug] = cat;
      return acc;
    },
    {} as Record<PushUpCategorySlug, PushUpCategorySpec>
  );

export function getCategorySpec(slug: PushUpCategorySlug): PushUpCategorySpec {
  return CATEGORY_BY_SLUG[slug];
}
