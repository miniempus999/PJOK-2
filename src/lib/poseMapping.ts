import type { CalibrationConfig, FitMode, MediaRect, PosePoint } from '../types/pjok';

/**
 * Standard MediaPipe Pose landmark indices
 */
export const POSE_IDX = {
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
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

/**
 * Clean athletic skeleton bone connections (skipping noisy face mesh lines for TV clarity)
 */
export const SKELETON_BONES: Array<[number, number]> = [
  // Torso
  [POSE_IDX.LEFT_SHOULDER, POSE_IDX.RIGHT_SHOULDER],
  [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_HIP],
  [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_HIP],
  [POSE_IDX.LEFT_HIP, POSE_IDX.RIGHT_HIP],
  // Left arm
  [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW],
  [POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
  // Right arm
  [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW],
  [POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
  // Left leg
  [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE],
  [POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE],
  [POSE_IDX.LEFT_ANKLE, POSE_IDX.LEFT_FOOT_INDEX],
  // Right leg
  [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE],
  [POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE],
  [POSE_IDX.RIGHT_ANKLE, POSE_IDX.RIGHT_FOOT_INDEX],
];

export const KEY_JOINT_INDICES = [
  POSE_IDX.NOSE,
  POSE_IDX.LEFT_SHOULDER,
  POSE_IDX.RIGHT_SHOULDER,
  POSE_IDX.LEFT_ELBOW,
  POSE_IDX.RIGHT_ELBOW,
  POSE_IDX.LEFT_WRIST,
  POSE_IDX.RIGHT_WRIST,
  POSE_IDX.LEFT_HIP,
  POSE_IDX.RIGHT_HIP,
  POSE_IDX.LEFT_KNEE,
  POSE_IDX.RIGHT_KNEE,
  POSE_IDX.LEFT_ANKLE,
  POSE_IDX.RIGHT_ANKLE,
];

/**
 * Computes the EXACT rendered rectangle of the video/image inside its stage container.
 * Both <video>/<img> and the overlay <canvas> share this exact pixel rect, eliminating
 * the classic Smart-TV / IFP CSS object-cover misalignment bug.
 */
export function computeMediaRect(
  containerWidth: number,
  containerHeight: number,
  mediaWidth: number,
  mediaHeight: number,
  fitMode: FitMode,
): MediaRect {
  if (containerWidth <= 0 || containerHeight <= 0 || mediaWidth <= 0 || mediaHeight <= 0) {
    return { left: 0, top: 0, width: Math.max(containerWidth, 0), height: Math.max(containerHeight, 0) };
  }

  const containerRatio = containerWidth / containerHeight;
  const mediaRatio = mediaWidth / mediaHeight;

  let width: number;
  let height: number;

  if (fitMode === 'contain') {
    if (mediaRatio > containerRatio) {
      width = containerWidth;
      height = containerWidth / mediaRatio;
    } else {
      height = containerHeight;
      width = containerHeight * mediaRatio;
    }
  } else {
    // cover mode: fills container while keeping true ratio; centered crop
    if (mediaRatio > containerRatio) {
      height = containerHeight;
      width = containerHeight * mediaRatio;
    } else {
      width = containerWidth;
      height = containerWidth / mediaRatio;
    }
  }

  return {
    left: (containerWidth - width) / 2,
    top: (containerHeight - height) / 2,
    width,
    height,
  };
}

/**
 * Maps a normalized MediaPipe landmark [0..1] into pixel space on the EXACT media-rect canvas.
 * Handles mirroring and manual PID webcam calibration (scale + X/Y offsets) in one place
 * so text labels drawn on the canvas are never mirrored backwards.
 */
export function mapLandmarkToCanvas(
  point: PosePoint,
  rectWidth: number,
  rectHeight: number,
  config: CalibrationConfig,
): { x: number; y: number } {
  const rawX = config.mirror ? 1 - point.x : point.x;
  const rawY = point.y;

  // Apply scale relative to frame center, then offset
  const scaledX = (rawX - 0.5) * config.scale + 0.5 + config.offsetX;
  const scaledY = (rawY - 0.5) * config.scale + 0.5 + config.offsetY;

  return {
    x: scaledX * rectWidth,
    y: scaledY * rectHeight,
  };
}

/**
 * Computes interior angle (0..180 deg) at joint B given points A - B - C
 * Uses pixel-ratio correction so angles are accurate even for non-square video frames (16:9 / 4:3).
 */
export function computeJointAngle(
  a: PosePoint | undefined,
  b: PosePoint | undefined,
  c: PosePoint | undefined,
  aspectRatio: number = 16 / 9,
): number | null {
  if (!a || !b || !c) return null;
  const bax = (a.x - b.x) * aspectRatio;
  const bay = a.y - b.y;
  const bcx = (c.x - b.x) * aspectRatio;
  const bcy = c.y - b.y;

  const magBA = Math.hypot(bax, bay);
  const magBC = Math.hypot(bcx, bcy);
  if (magBA < 1e-4 || magBC < 1e-4) return null;

  const dot = bax * bcx + bay * bcy;
  const cos = Math.max(-1, Math.min(1, dot / (magBA * magBC)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Computes true 3D interior angle (0..180 deg) at joint B using MediaPipe worldLandmarks (x, y, z in meters).
 * Crucial for front-view (laptop / PID TV) accuracy because z-depth captures elbow & knee bend
 * even when limbs move directly toward/away from the camera!
 */
export function compute3DJointAngle(
  a: PosePoint | undefined,
  b: PosePoint | undefined,
  c: PosePoint | undefined,
): number | null {
  if (!a || !b || !c) return null;
  if (a.z === undefined || b.z === undefined || c.z === undefined) return null;
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const baz = a.z - b.z;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = c.z - b.z;

  const magBA = Math.hypot(bax, bay, baz);
  const magBC = Math.hypot(bcx, bcy, bcz);
  if (magBA < 1e-4 || magBC < 1e-4) return null;

  const dot = bax * bcx + bay * bcy + baz * bcz;
  const cos = Math.max(-1, Math.min(1, dot / (magBA * magBC)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Selects the primary foreground student when multiple people appear in front of the PID TV
 * (e.g., classmates walking behind). Returns the matching index so we can read the paired
 * 3D worldLandmarks[index] accurately.
 */
export function selectPrimaryPose(
  poses: PosePoint[][],
  prevCenter: { x: number; y: number } | null,
): { pose: PosePoint[] | null; index: number; center: { x: number; y: number } | null } {
  if (!poses || poses.length === 0) {
    return { pose: null, index: -1, center: prevCenter };
  }
  if (poses.length === 1) {
    const p = poses[0];
    const cx = avgDefined([p[POSE_IDX.LEFT_HIP]?.x, p[POSE_IDX.RIGHT_HIP]?.x]) ?? 0.5;
    const cy = avgDefined([p[POSE_IDX.LEFT_HIP]?.y, p[POSE_IDX.RIGHT_HIP]?.y]) ?? 0.5;
    return { pose: p, index: 0, center: { x: cx, y: cy } };
  }

  let bestPose = poses[0];
  let bestIndex = 0;
  let bestScore = -Infinity;
  let bestCenter = { x: 0.5, y: 0.5 };

  for (let i = 0; i < poses.length; i++) {
    const pose = poses[i];
    const lS = pose[POSE_IDX.LEFT_SHOULDER];
    const rS = pose[POSE_IDX.RIGHT_SHOULDER];
    const lH = pose[POSE_IDX.LEFT_HIP];
    const rH = pose[POSE_IDX.RIGHT_HIP];
    const points = [lS, rS, lH, rH].filter(Boolean) as PosePoint[];
    if (points.length < 2) continue;

    const minX = Math.min(...points.map((pt) => pt.x));
    const maxX = Math.max(...points.map((pt) => pt.x));
    const minY = Math.min(...points.map((pt) => pt.y));
    const maxY = Math.max(...points.map((pt) => pt.y));
    const area = Math.max(0.01, (maxX - minX) * (maxY - minY));

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const distFromCenter = Math.hypot(cx - 0.5, cy - 0.5);

    let score = area * 4.5 - distFromCenter * 0.45;
    if (prevCenter) {
      const distPrev = Math.hypot(cx - prevCenter.x, cy - prevCenter.y);
      score -= distPrev * 0.8;
    }

    if (score > bestScore) {
      bestScore = score;
      bestPose = pose;
      bestIndex = i;
      bestCenter = { x: cx, y: cy };
    }
  }

  return { pose: bestPose, index: bestIndex, center: bestCenter };
}

function avgDefined(vals: Array<number | undefined>): number | null {
  const valid = vals.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

/**
 * Industry-standard One-Euro Filter + micro-jitter deadzone for MediaPipe Pose.
 * Rock-solid when standing still (zero webcam shiver!), yet snappy during fast swings.
 * Can be instantiated separately for 2D landmarks and 3D worldLandmarks.
 */
function smoothingFactor(te: number, cutoffHz: number): number {
  const r = 2 * Math.PI * cutoffHz * te;
  return r / (r + 1);
}

export class PoseSmoother {
  private prev: PosePoint[] | null = null;
  private prevD: Array<{ x: number; y: number; z: number }> | null = null;
  private prevTsMs: number | null = null;

  reset() {
    this.prev = null;
    this.prevD = null;
    this.prevTsMs = null;
  }

  /**
   * @param landmarks Normalized 2D landmarks or 3D worldLandmarks
   * @param responsiveness 0.15 (extra calm) .. 0.85 (ultra snappy)
   * @param isWorld True when smoothing meter-space 3D worldLandmarks
   * @param timestampMs Monotonic timestamp in ms
   */
  smooth(
    landmarks: PosePoint[],
    responsiveness: number,
    isWorld = false,
    timestampMs?: number,
  ): PosePoint[] {
    const now = timestampMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!this.prev || !this.prevD || this.prev.length !== landmarks.length || this.prevTsMs === null) {
      this.prev = landmarks.map((p) => ({ ...p }));
      this.prevD = landmarks.map(() => ({ x: 0, y: 0, z: 0 }));
      this.prevTsMs = now;
      return this.prev;
    }

    const te = Math.max(1 / 120, Math.min(0.2, (now - this.prevTsMs) / 1000));
    this.prevTsMs = now;

    // Map UI slider (0.15..0.85) cleanly onto One-Euro parameters
    const resp = Math.max(0.1, Math.min(0.9, responsiveness));
    const minCutoff = 0.55 + resp * 1.45; // calm cutoff when standing still (0.7..1.8 Hz)
    const beta = isWorld ? 5.0 + resp * 5.0 : 28 + resp * 44; // ultra-snappy response during fast swings!
    const dCutoff = 2.6;
    const deadzone = isWorld ? 0.012 : 0.0055; // suppresses stationary sensor noise completely
    const snapThreshold = isWorld ? 0.085 : 0.042; // real fast movement -> near-zero lag!

    const next: PosePoint[] = landmarks.map((curr, idx) => {
      const old = this.prev![idx];
      const oldD = this.prevD![idx];
      const vis = curr.visibility ?? 1;

      if (vis < 0.2) {
        return { ...curr };
      }

      // Compute filtered velocity magnitude
      const dxRaw = (curr.x - old.x) / te;
      const dyRaw = (curr.y - old.y) / te;
      const cz = curr.z ?? 0;
      const oz = old.z ?? 0;
      const dzRaw = (cz - oz) / te;

      const aD = smoothingFactor(te, dCutoff);
      const dx = oldD.x + (dxRaw - oldD.x) * aD;
      const dy = oldD.y + (dyRaw - oldD.y) * aD;
      const dz = oldD.z + (dzRaw - oldD.z) * aD;
      this.prevD![idx] = { x: dx, y: dy, z: dz };

      // Apply soft deadzone when displacement is just webcam shiver (including z-depth for 3D angles)
      const delta = isWorld
        ? Math.hypot(curr.x - old.x, curr.y - old.y, cz - oz)
        : Math.hypot(curr.x - old.x, curr.y - old.y);
      const speed = isWorld ? Math.hypot(dx, dy, dz) : Math.hypot(dx, dy);

      let alpha: number;
      if (delta >= snapThreshold) {
        // Explosive fast swing: snap right to the true limb position with minimal lag
        alpha = 0.88;
      } else if (delta < deadzone) {
        // Heavily lock stationary joint so lines don't shiver on screen
        alpha = smoothingFactor(te, 0.16);
      } else {
        const cutoff = minCutoff + beta * speed;
        alpha = smoothingFactor(te, cutoff);
      }

      return {
        x: old.x + (curr.x - old.x) * alpha,
        y: old.y + (curr.y - old.y) * alpha,
        z: curr.z !== undefined && old.z !== undefined ? oz + (cz - oz) * alpha : curr.z,
        visibility:
          old.visibility !== undefined
            ? old.visibility + (vis - old.visibility) * 0.45
            : vis,
      };
    });

    this.prev = next;
    return next;
  }
}
