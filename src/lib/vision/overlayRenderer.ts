import {
  BODY_SKELETON_CONNECTIONS,
  LandmarkPoint,
  POSE_LANDMARK,
  TrackingFramePacket,
} from "./types";

export type JointHealth = "ok" | "warn" | "error" | "muted";

export interface OverlayRenderOptions {
  mirror: boolean;
  showReferenceGhost: boolean;
  showAngles: boolean;
  targetBottomAngleDeg: number;
  repPhase: string;
  jointHealth: Record<number, JointHealth>;
  formQualityScore: number;
}

function mapX(x: number, width: number, mirror: boolean): number {
  return (mirror ? 1 - x : x) * width;
}

function mapY(y: number, height: number): number {
  return y * height;
}

function colorForHealth(health: JointHealth): string {
  switch (health) {
    case "error":
      return "#F43F5E"; // Rose 500
    case "warn":
      return "#F59E0B"; // Amber 500
    case "muted":
      return "#64748B"; // Slate 500
    case "ok":
    default:
      return "#10B981"; // Emerald 500
  }
}

/**
 * Draws a transparent biomechanical reference posture ghost skeleton aligned to
 * the athlete's current shoulder/ankle span so users can compare actual alignment
 * against an ideal straight plank line and target chest depth.
 */
function drawReferenceGhost(
  ctx: CanvasRenderingContext2D,
  landmarks: ReadonlyArray<LandmarkPoint>,
  width: number,
  height: number,
  mirror: boolean,
  repPhase: string
): void {
  const ls = landmarks[POSE_LANDMARK.LEFT_SHOULDER];
  const rs = landmarks[POSE_LANDMARK.RIGHT_SHOULDER];
  const la = landmarks[POSE_LANDMARK.LEFT_ANKLE];
  const ra = landmarks[POSE_LANDMARK.RIGHT_ANKLE];
  const lw = landmarks[POSE_LANDMARK.LEFT_WRIST];
  const rw = landmarks[POSE_LANDMARK.RIGHT_WRIST];

  if (!ls || !rs || !lw || !rw) return;
  if ((ls.visibility < 0.35 && rs.visibility < 0.35) || (lw.visibility < 0.35 && rw.visibility < 0.35)) {
    return;
  }

  const shoulderX = mapX((ls.x + rs.x) / 2, width, mirror);
  const shoulderY = mapY((ls.y + rs.y) / 2, height);
  const wristX = mapX((lw.x + rw.x) / 2, width, mirror);
  const wristY = mapY((lw.y + rw.y) / 2, height);

  // Target ideal shoulder height for bottom vs top phase
  const armLength = Math.hypot(shoulderX - wristX, shoulderY - wristY);
  const targetShoulderY =
    repPhase === "DESCENDING" || repPhase === "BOTTOM_POSITION"
      ? wristY - Math.max(armLength * 0.28, 18)
      : shoulderY;

  const hasAnkles = Boolean(la && ra && (la.visibility >= 0.35 || ra.visibility >= 0.35));

  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
  ctx.fillStyle = "rgba(56, 189, 248, 0.30)";
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 6]);

  if (hasAnkles && la && ra) {
    const ankleX = mapX((la.x + ra.x) / 2, width, mirror);
    const ankleY = mapY((la.y + ra.y) / 2, height);
    const idealHipX = (shoulderX + ankleX) / 2;
    const idealHipY = (targetShoulderY + ankleY) / 2;

    // Ideal straight plank spine line when ankles are visible (side / 45-degree view)
    ctx.beginPath();
    ctx.moveTo(shoulderX, targetShoulderY);
    ctx.lineTo(idealHipX, idealHipY);
    ctx.lineTo(ankleX, ankleY);
    ctx.stroke();

    for (const pt of [
      { x: idealHipX, y: idealHipY },
      { x: ankleX, y: ankleY },
    ]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Front-facing view hides ankles behind hips; show shoulder-span alignment target line
    const lsX = mapX(ls.x, width, mirror);
    const rsX = mapX(rs.x, width, mirror);
    const halfSpan = Math.max(Math.abs(lsX - rsX) * 0.55, 42);
    ctx.beginPath();
    ctx.moveTo(shoulderX - halfSpan, targetShoulderY);
    ctx.lineTo(shoulderX + halfSpan, targetShoulderY);
    ctx.stroke();
  }

  // Reference target chest line at bottom phase
  if (repPhase === "DESCENDING" || repPhase === "BOTTOM_POSITION") {
    ctx.strokeStyle = "rgba(16, 185, 129, 0.5)";
    ctx.beginPath();
    ctx.moveTo(shoulderX - 42, targetShoulderY);
    ctx.lineTo(shoulderX + 42, targetShoulderY);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(shoulderX, targetShoulderY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawElbowAngleGauge(
  ctx: CanvasRenderingContext2D,
  shoulder: LandmarkPoint,
  elbow: LandmarkPoint,
  wrist: LandmarkPoint,
  angleDeg: number,
  width: number,
  height: number,
  mirror: boolean,
  health: JointHealth
): void {
  const sx = mapX(shoulder.x, width, mirror);
  const sy = mapY(shoulder.y, height);
  const ex = mapX(elbow.x, width, mirror);
  const ey = mapY(elbow.y, height);
  const wx = mapX(wrist.x, width, mirror);
  const wy = mapY(wrist.y, height);

  const a1 = Math.atan2(sy - ey, sx - ex);
  const a2 = Math.atan2(wy - ey, wx - ex);

  let diff = a2 - a1;
  while (diff <= -Math.PI) diff += Math.PI * 2;
  while (diff > Math.PI) diff -= Math.PI * 2;

  ctx.save();
  ctx.strokeStyle = colorForHealth(health);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(ex, ey, 22, a1, a1 + diff, diff < 0);
  ctx.stroke();

  const label = `${Math.round(angleDeg)}°`;
  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  const textWidth = ctx.measureText(label).width;
  const bx = ex + 14;
  const by = ey - 18;
  ctx.fillStyle = "rgba(5, 7, 11, 0.82)";
  ctx.beginPath();
  ctx.roundRect(bx - 5, by - 13, textWidth + 10, 18, 5);
  ctx.fill();

  ctx.fillStyle = "#F8FAFC";
  ctx.fillText(label, bx, by);
  ctx.restore();
}

export function renderPoseOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  packet: TrackingFramePacket | null,
  options: OverlayRenderOptions
): void {
  ctx.clearRect(0, 0, width, height);
  if (!packet || packet.landmarks.length === 0) return;

  const { landmarks, metrics } = packet;

  if (options.showReferenceGhost) {
    drawReferenceGhost(
      ctx,
      landmarks,
      width,
      height,
      options.mirror,
      options.repPhase
    );
  }

  // Draw bone connections
  ctx.save();
  ctx.lineCap = "round";
  for (const [fromIdx, toIdx] of BODY_SKELETON_CONNECTIONS) {
    const a = landmarks[fromIdx];
    const b = landmarks[toIdx];
    if (!a || !b || a.visibility < 0.35 || b.visibility < 0.35) continue;

    const hA = options.jointHealth[fromIdx] ?? "ok";
    const hB = options.jointHealth[toIdx] ?? "ok";
    const worst: JointHealth =
      hA === "error" || hB === "error"
        ? "error"
        : hA === "warn" || hB === "warn"
        ? "warn"
        : a.isInterpolated || b.isInterpolated
        ? "muted"
        : "ok";

    ctx.strokeStyle = colorForHealth(worst);
    ctx.globalAlpha = a.isInterpolated || b.isInterpolated ? 0.55 : 0.92;
    ctx.lineWidth = worst === "error" ? 4.5 : 3.2;

    ctx.beginPath();
    ctx.moveTo(mapX(a.x, width, options.mirror), mapY(a.y, height));
    ctx.lineTo(mapX(b.x, width, options.mirror), mapY(b.y, height));
    ctx.stroke();
  }
  ctx.restore();

  // Draw bounding framing alert border if body is clipped or out of optimal distance
  if (
    packet.framingStatus === "edge_clipped" ||
    packet.framingStatus === "too_close" ||
    packet.framingStatus === "too_far"
  ) {
    ctx.save();
    ctx.strokeStyle = "rgba(245, 158, 11, 0.65)";
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.restore();
  }

  // Draw joint nodes & problematic joint highlight rings
  ctx.save();
  for (let i = 11; i < landmarks.length; i++) {
    const lm = landmarks[i];
    if (!lm || lm.visibility < 0.35) continue;

    const x = mapX(lm.x, width, options.mirror);
    const y = mapY(lm.y, height);
    const health = lm.isInterpolated ? "muted" : options.jointHealth[i] ?? "ok";
    const color = colorForHealth(health);

    if (health === "error" || health === "warn") {
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.7;
      ctx.stroke();
    }

    ctx.globalAlpha = lm.isInterpolated ? 0.6 : 1;
    ctx.beginPath();
    ctx.arc(x, y, health === "error" ? 6 : 4.8, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "#05070B";
    ctx.stroke();
  }
  ctx.restore();

  // Elbow angle arcs
  if (options.showAngles) {
    const ls = landmarks[POSE_LANDMARK.LEFT_SHOULDER];
    const le = landmarks[POSE_LANDMARK.LEFT_ELBOW];
    const lw = landmarks[POSE_LANDMARK.LEFT_WRIST];
    if (
      metrics.leftElbowAngleDeg !== null &&
      ls &&
      le &&
      lw &&
      le.visibility >= 0.42
    ) {
      drawElbowAngleGauge(
        ctx,
        ls,
        le,
        lw,
        metrics.leftElbowAngleDeg,
        width,
        height,
        options.mirror,
        options.jointHealth[POSE_LANDMARK.LEFT_ELBOW] ?? "ok"
      );
    }

    const rs = landmarks[POSE_LANDMARK.RIGHT_SHOULDER];
    const re = landmarks[POSE_LANDMARK.RIGHT_ELBOW];
    const rw = landmarks[POSE_LANDMARK.RIGHT_WRIST];
    if (
      metrics.rightElbowAngleDeg !== null &&
      rs &&
      re &&
      rw &&
      re.visibility >= 0.42
    ) {
      drawElbowAngleGauge(
        ctx,
        rs,
        re,
        rw,
        metrics.rightElbowAngleDeg,
        width,
        height,
        options.mirror,
        options.jointHealth[POSE_LANDMARK.RIGHT_ELBOW] ?? "ok"
      );
    }
  }
}
