export const POSE_LANDMARK = {
  NOSE: 0,
  LEFT_EYE_INNER: 1,
  LEFT_EYE: 2,
  LEFT_EYE_OUTER: 3,
  RIGHT_EYE_INNER: 4,
  RIGHT_EYE: 5,
  RIGHT_EYE_OUTER: 6,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  MOUTH_LEFT: 9,
  MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_PINKY: 17,
  RIGHT_PINKY: 18,
  LEFT_INDEX: 19,
  RIGHT_INDEX: 20,
  LEFT_THUMB: 21,
  RIGHT_THUMB: 22,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

export const BODY_SKELETON_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [POSE_LANDMARK.LEFT_SHOULDER, POSE_LANDMARK.RIGHT_SHOULDER],
  [POSE_LANDMARK.LEFT_SHOULDER, POSE_LANDMARK.LEFT_ELBOW],
  [POSE_LANDMARK.LEFT_ELBOW, POSE_LANDMARK.LEFT_WRIST],
  [POSE_LANDMARK.RIGHT_SHOULDER, POSE_LANDMARK.RIGHT_ELBOW],
  [POSE_LANDMARK.RIGHT_ELBOW, POSE_LANDMARK.RIGHT_WRIST],
  [POSE_LANDMARK.LEFT_SHOULDER, POSE_LANDMARK.LEFT_HIP],
  [POSE_LANDMARK.RIGHT_SHOULDER, POSE_LANDMARK.RIGHT_HIP],
  [POSE_LANDMARK.LEFT_HIP, POSE_LANDMARK.RIGHT_HIP],
  [POSE_LANDMARK.LEFT_HIP, POSE_LANDMARK.LEFT_KNEE],
  [POSE_LANDMARK.LEFT_KNEE, POSE_LANDMARK.LEFT_ANKLE],
  [POSE_LANDMARK.RIGHT_HIP, POSE_LANDMARK.RIGHT_KNEE],
  [POSE_LANDMARK.RIGHT_KNEE, POSE_LANDMARK.RIGHT_ANKLE],
  [POSE_LANDMARK.LEFT_ANKLE, POSE_LANDMARK.LEFT_HEEL],
  [POSE_LANDMARK.LEFT_HEEL, POSE_LANDMARK.LEFT_FOOT_INDEX],
  [POSE_LANDMARK.RIGHT_ANKLE, POSE_LANDMARK.RIGHT_HEEL],
  [POSE_LANDMARK.RIGHT_HEEL, POSE_LANDMARK.RIGHT_FOOT_INDEX],
];

export interface RawLandmarkInput {
  x: number;
  y: number;
  z: number;
  visibility?: number;
  presence?: number;
}

export interface LandmarkPoint {
  index: number;
  x: number;
  y: number;
  z: number;
  visibility: number;
  presence: number;
  isInterpolated: boolean;
}

export type LightingStatus = "good" | "too_dark" | "too_bright" | "low_contrast";
export type SharpnessStatus = "sharp" | "blurry";
export type FramingStatus =
  | "optimal"
  | "too_close"
  | "too_far"
  | "edge_clipped"
  | "no_person";

export interface EnvironmentDiagnostics {
  meanLuminance: number;
  contrastStdDev: number;
  blurVariance: number;
  cameraMotionScore: number;
  lightingStatus: LightingStatus;
  sharpnessStatus: SharpnessStatus;
  openCvActive: boolean;
  lowLightEnhanced?: boolean;
}

export type CameraViewEstimate = "side" | "angled_45" | "front" | "unknown";

export interface MovementMetrics {
  leftElbowAngleDeg: number | null;
  rightElbowAngleDeg: number | null;
  activeElbowAngleDeg: number | null;
  bodyAlignmentAngleDeg: number | null;
  kneeAngleDeg: number | null;
  shoulderFlareDeg: number | null;
  torsoPitchDeg: number | null;
  handToShoulderWidthRatio: number | null;
  wristVerticalOffsetNorm: number | null;
  asymmetryIndex: number | null;
  shoulderVerticalVelocity: number;
  wristVerticalVelocity: number;
  hipToShoulderDeltaY: number | null;
  ankleToShoulderDeltaY: number | null;
  shoulderToWristDeltaY: number | null;
  isPushUpStance: boolean;
  chestDepthRatio: number;
  estimatedCameraView: CameraViewEstimate;
  dominantSide: "left" | "right" | "both";
}

export type TrackingStatus =
  | "initializing"
  | "no_person"
  | "partial_occlusion"
  | "low_confidence"
  | "ready"
  | "tracking";

export type DelegateMode = "GPU" | "CPU" | "SIMULATOR";

export interface TrackingFramePacket {
  frameId: number;
  timestampMs: number;
  trackId: string | null;
  detectedPersonCount: number;
  trackingStatus: TrackingStatus;
  framingStatus: FramingStatus;
  framingGuidance: string | null;
  confidenceScore: number;
  landmarks: LandmarkPoint[];
  worldLandmarks: LandmarkPoint[];
  environment: EnvironmentDiagnostics;
  metrics: MovementMetrics;
  telemetry: {
    fps: number;
    inferenceLatencyMs: number;
    openCvLatencyMs: number;
    delegate: DelegateMode;
    modelComplexity: "lite" | "full";
    processingWidth: number;
    processingHeight: number;
  };
}

export interface TrackingEngineConfig {
  numPoses: number;
  minPoseDetectionConfidence: number;
  minPosePresenceConfidence: number;
  minTrackingConfidence: number;
  jointVisibilityThreshold: number;
  occlusionGraceMs: number;
  preferredDelegate: "AUTO" | "GPU" | "CPU";
  modelComplexity: "lite" | "full";
  enableOpenCvDiagnostics: boolean;
  enableLowLightEnhancement: boolean;
  mirrorVideo: boolean;
}

export const DEFAULT_TRACKING_CONFIG: TrackingEngineConfig = {
  numPoses: 1,
  minPoseDetectionConfidence: 0.45,
  minPosePresenceConfidence: 0.45,
  minTrackingConfidence: 0.45,
  jointVisibilityThreshold: 0.38,
  occlusionGraceMs: 450,
  preferredDelegate: "AUTO",
  modelComplexity: "full",
  enableOpenCvDiagnostics: true,
  enableLowLightEnhancement: true,
  mirrorVideo: true,
};

export type WorkerInboundMessage =
  | {
      type: "INIT";
      config: TrackingEngineConfig;
    }
  | {
      type: "UPDATE_CONFIG";
      config: Partial<TrackingEngineConfig>;
    }
  | {
      type: "PROCESS_FRAME";
      frameId: number;
      timestampMs: number;
      imageBitmap: ImageBitmap;
      processingWidth: number;
      processingHeight: number;
    }
  | {
      type: "RESET_TRACKING";
    }
  | {
      type: "CLOSE";
    };

export type WorkerOutboundMessage =
  | {
      type: "INIT_PROGRESS";
      stage: "loading_wasm" | "loading_model" | "loading_opencv" | "ready";
      detail: string;
    }
  | {
      type: "READY";
      delegate: DelegateMode;
      modelComplexity: "lite" | "full";
      openCvActive: boolean;
    }
  | {
      type: "FRAME_RESULT";
      packet: TrackingFramePacket;
    }
  | {
      type: "ERROR";
      fatal: boolean;
      message: string;
    };
