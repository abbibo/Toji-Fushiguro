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
      bottomMaxElbowAngleDeg: 95,
      lockoutMinElbowAngleDeg: 158,
      startTriggerElbowAngleDeg: 146,
      minPlankAlignmentDeg: 154,
      warnPlankAlignmentDeg: 164,
      maxPlankAlignmentDeg: 206,
      maxShoulderFlareDeg: 68,
      maxWristDriftNorm: 0.16,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 520,
      minQualityScoreToCount: 60,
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
      bottomMaxElbowAngleDeg: 98,
      lockoutMinElbowAngleDeg: 156,
      startTriggerElbowAngleDeg: 145,
      minPlankAlignmentDeg: 154,
      warnPlankAlignmentDeg: 164,
      maxPlankAlignmentDeg: 206,
      maxShoulderFlareDeg: 78,
      maxWristDriftNorm: 0.25,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 520,
      minQualityScoreToCount: 60,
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
      bottomMaxElbowAngleDeg: 94,
      lockoutMinElbowAngleDeg: 158,
      startTriggerElbowAngleDeg: 146,
      minPlankAlignmentDeg: 155,
      warnPlankAlignmentDeg: 165,
      maxPlankAlignmentDeg: 204,
      maxShoulderFlareDeg: 48,
      maxWristDriftNorm: 0.14,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 520,
      minQualityScoreToCount: 60,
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
      bottomMaxElbowAngleDeg: 96,
      lockoutMinElbowAngleDeg: 158,
      startTriggerElbowAngleDeg: 146,
      minPlankAlignmentDeg: 155,
      warnPlankAlignmentDeg: 165,
      maxPlankAlignmentDeg: 205,
      maxShoulderFlareDeg: 52,
      maxWristDriftNorm: 0.18,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 550,
      minQualityScoreToCount: 60,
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
      bottomMaxElbowAngleDeg: 98,
      lockoutMinElbowAngleDeg: 156,
      startTriggerElbowAngleDeg: 145,
      minPlankAlignmentDeg: 155,
      warnPlankAlignmentDeg: 165,
      maxPlankAlignmentDeg: 205,
      maxShoulderFlareDeg: 70,
      maxWristDriftNorm: 0.22,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 480,
      minQualityScoreToCount: 58,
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
      bottomMaxElbowAngleDeg: 95,
      lockoutMinElbowAngleDeg: 157,
      startTriggerElbowAngleDeg: 146,
      minPlankAlignmentDeg: 154,
      warnPlankAlignmentDeg: 164,
      maxPlankAlignmentDeg: 205,
      maxShoulderFlareDeg: 70,
      maxWristDriftNorm: 0.2,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 520,
      minQualityScoreToCount: 60,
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
      bottomMaxElbowAngleDeg: 98,
      lockoutMinElbowAngleDeg: 156,
      startTriggerElbowAngleDeg: 145,
      minPlankAlignmentDeg: 154,
      warnPlankAlignmentDeg: 164,
      maxPlankAlignmentDeg: 205,
      maxShoulderFlareDeg: 70,
      maxWristDriftNorm: 0.22,
      allowElevatedHips: false,
      allowBentKnees: true,
      minRepDurationMs: 480,
      minQualityScoreToCount: 58,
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
      bottomMaxElbowAngleDeg: 95,
      lockoutMinElbowAngleDeg: 156,
      startTriggerElbowAngleDeg: 146,
      minPlankAlignmentDeg: 152,
      warnPlankAlignmentDeg: 162,
      maxPlankAlignmentDeg: 208,
      maxShoulderFlareDeg: 80,
      maxWristDriftNorm: 0.35,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 600,
      minQualityScoreToCount: 60,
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
      bottomMaxElbowAngleDeg: 98,
      lockoutMinElbowAngleDeg: 155,
      startTriggerElbowAngleDeg: 144,
      minPlankAlignmentDeg: 60,
      warnPlankAlignmentDeg: 70,
      maxPlankAlignmentDeg: 140,
      maxShoulderFlareDeg: 65,
      maxWristDriftNorm: 0.25,
      allowElevatedHips: true,
      allowBentKnees: false,
      minRepDurationMs: 540,
      minQualityScoreToCount: 60,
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
      bottomMaxElbowAngleDeg: 100,
      lockoutMinElbowAngleDeg: 155,
      startTriggerElbowAngleDeg: 145,
      minPlankAlignmentDeg: 150,
      warnPlankAlignmentDeg: 162,
      maxPlankAlignmentDeg: 210,
      maxShoulderFlareDeg: 75,
      maxWristDriftNorm: 0.22,
      allowElevatedHips: false,
      allowBentKnees: false,
      minRepDurationMs: 360,
      minQualityScoreToCount: 60,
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
