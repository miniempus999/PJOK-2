import type {
  CalibrationConfig,
  MetricStatus,
  PosePoint,
  ReferencePoseRecord,
  TechniqueEvaluation,
  TechniqueId,
  ViewAngle,
} from '../types/pjok';
import {
  KEY_JOINT_INDICES,
  mapLandmarkToCanvas,
  POSE_IDX,
  SKELETON_BONES,
} from './poseMapping';

const STATUS_COLORS: Record<MetricStatus, { stroke: string; fill: string; text: string }> = {
  ideal: { stroke: '#10B981', fill: 'rgba(16, 185, 129, 0.28)', text: '#ECFDF5' },
  hampir: { stroke: '#F59E0B', fill: 'rgba(245, 158, 11, 0.28)', text: '#FFFBEB' },
  koreksi: { stroke: '#EF4444', fill: 'rgba(239, 68, 68, 0.30)', text: '#FEF2F2' },
  tidak_terlihat: { stroke: '#94A3B8', fill: 'rgba(148, 163, 184, 0.2)', text: '#F1F5F9' },
};

/**
 * Draws a subtle standing guide frame on the canvas tailored for Depan vs Samping view.
 */
export function drawAlignmentGuide(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  _techniqueId: TechniqueId,
  viewAngle: ViewAngle,
) {
  ctx.save();
  const padX = width * 0.14;
  const padTop = height * 0.08;
  const padBottom = height * 0.05;
  const boxW = width - padX * 2;
  const boxH = height - padTop - padBottom;

  const corner = Math.min(boxW, boxH) * 0.09;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = Math.max(2.5, width * 0.003);

  const corners: Array<[number, number, number, number]> = [
    [padX, padTop, 1, 1],
    [padX + boxW, padTop, -1, 1],
    [padX, padTop + boxH, 1, -1],
    [padX + boxW, padTop + boxH, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * corner, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * corner);
    ctx.stroke();
  }

  // Faint floor reference line
  const floorY = height * 0.9;
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX + 20, floorY);
  ctx.lineTo(padX + boxW - 20, floorY);
  ctx.stroke();

  // Short placement hint inside canvas
  const hint =
    _techniqueId === 'sb_sundulan'
      ? 'Cukup pinggang–kepala terlihat · sambut bola dengan dahi'
      : _techniqueId.startsWith('sb_')
        ? 'Berdiri 2,2–3,5 m agar badan sampai kaki terlihat utuh'
        : viewAngle === 'depan'
          ? 'Menghadap depan · sambut bola dari arah layar'
          : 'Berdiri menyamping · kepala sampai kaki masuk bingkai';
  ctx.setLineDash([]);
  const fontSize = Math.max(12, Math.min(18, width * 0.017));
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(hint).width;
  const pillW = tw + 26;
  const pillH = fontSize + 14;
  const px = width / 2 - pillW / 2;
  const py = height * 0.935 - pillH / 2;
  ctx.fillStyle = 'rgba(11, 18, 32, 0.62)';
  roundRectPath(ctx, px, py, pillW, pillH, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
  ctx.fillText(hint, width / 2, height * 0.935);

  ctx.restore();
}

/**
 * Draws an incoming virtual volleyball arcing from the upper side net (never blocking the face!)
 * toward the student's actual wrist/forehead contact zone, then bouncing UP on contact.
 */
export function drawIncomingBall(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  techniqueId: TechniqueId,
  viewAngle: ViewAngle,
  phaseSec: number,
  landmarks?: PosePoint[] | null,
  config?: CalibrationConfig | null,
  evalStatus?: MetricStatus | null,
) {
  ctx.save();
  const cycle = 2.6; // seconds per toss
  const t = (phaseSec % cycle) / cycle; // 0..0.68 incoming, 0.68..1.0 bounce UP!

  // Default target zone
  let targetX = width * 0.5;
  let targetY = height * 0.58;

  // Anchor target directly to live wrist midpoint / forehead when visible
  if (landmarks && config) {
    if (techniqueId === 'passing_atas') {
      const nose = landmarks[POSE_IDX.NOSE];
      if (nose && (nose.visibility ?? 0) > 0.5) {
        const pn = mapLandmarkToCanvas(nose, width, height, config);
        targetX = pn.x;
        targetY = Math.max(height * 0.08, pn.y - height * 0.14);
      } else {
        targetX = width * 0.5;
        targetY = height * 0.14;
      }
    } else if (techniqueId === 'passing_bawah') {
      const lw = landmarks[POSE_IDX.LEFT_WRIST];
      const rw = landmarks[POSE_IDX.RIGHT_WRIST];
      if (lw && rw && (lw.visibility ?? 0) > 0.35 && (rw.visibility ?? 0) > 0.35) {
        const pl = mapLandmarkToCanvas(lw, width, height, config);
        const pr = mapLandmarkToCanvas(rw, width, height, config);
        targetX = (pl.x + pr.x) / 2;
        targetY = Math.min(height * 0.84, (pl.y + pr.y) / 2 - 12);
      }
    } else if (techniqueId === 'servis_atas') {
      const nose = landmarks[POSE_IDX.NOSE];
      if (nose && (nose.visibility ?? 0) > 0.4) {
        const pn = mapLandmarkToCanvas(nose, width, height, config);
        targetX = pn.x + width * 0.06;
        targetY = Math.max(height * 0.1, pn.y - height * 0.16);
      } else {
        targetX = width * 0.56;
        targetY = height * 0.18;
      }
    } else {
      const lw = landmarks[POSE_IDX.LEFT_WRIST];
      if (lw && (lw.visibility ?? 0) > 0.35) {
        const pl = mapLandmarkToCanvas(lw, width, height, config);
        targetX = pl.x;
        targetY = pl.y;
      }
    }
  } else if (techniqueId === 'passing_atas' || techniqueId === 'servis_atas') {
    targetY = height * 0.14;
  }

  // Launch from an upper-side net corner so the ball NEVER hovers over the student's face
  const startX =
    viewAngle === 'samping'
      ? width * 0.94
      : techniqueId === 'servis_bawah'
        ? width * 0.24
        : width * 0.18;
  const startY = viewAngle === 'samping' ? height * 0.24 : height * 0.15;

  // Exit bounce direction when ball strikes arms/hands
  const isIdeal = evalStatus === 'ideal';
  const exitX =
    viewAngle === 'samping'
      ? width * 0.92
      : isIdeal
        ? targetX + (width * 0.5 - targetX) * 0.2
        : width * 0.84;
  const exitY = isIdeal ? height * 0.04 : height * 0.26;

  const impactT = 0.68;
  const ringR = Math.max(20, Math.min(34, width * 0.032));

  // Subtle dashed incoming arc preview (only during approach)
  if (t <= impactT) {
    const p = t / impactT;
    ctx.beginPath();
    ctx.arc(targetX, targetY, ringR * (1.35 - 0.35 * p), 0, Math.PI * 2);
    ctx.strokeStyle =
      p > 0.82
        ? isIdeal
          ? 'rgba(16, 185, 129, 0.95)'
          : 'rgba(245, 158, 11, 0.85)'
        : 'rgba(56, 189, 248, 0.5)';
    ctx.lineWidth = p > 0.82 ? 3.5 : 2;
    ctx.setLineDash(p > 0.82 ? [] : [6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // Ripple flash at contact moment
    const bt = (t - impactT) / (1 - impactT);
    ctx.beginPath();
    ctx.arc(targetX, targetY, ringR * (1 + bt * 0.9), 0, Math.PI * 2);
    ctx.strokeStyle = isIdeal
      ? `rgba(16, 185, 129, ${Math.max(0, 0.85 * (1 - bt))})`
      : `rgba(245, 158, 11, ${Math.max(0, 0.7 * (1 - bt))})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  let bx: number;
  let by: number;
  let ballR: number;
  let alpha: number;
  const baseR = Math.max(17, Math.min(30, width * 0.028));

  if (t <= impactT) {
    const p = t / impactT;
    const ease = p * p;
    bx = startX + (targetX - startX) * p;
    const arcLift = -Math.sin(p * Math.PI) * height * 0.12;
    by = startY + (targetY - startY) * ease + arcLift;
    ballR = viewAngle === 'depan' ? baseR * (0.45 + 0.55 * ease) : baseR * 0.92;
    alpha = Math.min(1, p * 4.5);
  } else {
    const bt = (t - impactT) / (1 - impactT);
    bx = targetX + (exitX - targetX) * bt;
    by = targetY + (exitY - targetY) * Math.sin(bt * Math.PI * 0.5);
    ballR = viewAngle === 'depan' ? baseR * (1 - 0.45 * bt) : baseR * 0.88;
    alpha = Math.max(0, 1 - Math.max(0, (bt - 0.45) / 0.55));
  }

  // Draw volleyball
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(bx, by, ballR, 0, Math.PI * 2);
  ctx.fillStyle = '#FACC15';
  ctx.fill();
  ctx.strokeStyle = '#0284C7';
  ctx.lineWidth = Math.max(2, ballR * 0.12);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(bx, by, ballR * 0.72, 0.25 + t * 4, Math.PI + 0.25 + t * 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bx, by, ballR * 0.72, Math.PI + 0.8 + t * 4, Math.PI * 2 - 0.3 + t * 4);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the calibrated athletic skeleton overlay, color-coded bones, angle protractors,
 * and non-mirrored readable degree labels designed for 3–5 meter classroom PID viewing.
 */
export function drawSkeletonOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmarks: PosePoint[],
  evaluation: TechniqueEvaluation,
  config: CalibrationConfig,
) {
  const overallColor = STATUS_COLORS[evaluation.status].stroke;
  const boneWidth = Math.max(3, Math.min(7, width * 0.0055));
  const jointRadius = Math.max(5, Math.min(10, width * 0.008));

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const mapped = landmarks.map((pt) => mapLandmarkToCanvas(pt, width, height, config));

  const jointStatusMap = new Map<number, MetricStatus>();
  for (const m of evaluation.metrics) {
    if (m.angleTriplet) {
      const [, vertex] = m.angleTriplet;
      jointStatusMap.set(vertex, m.status);
    }
  }

  // Highlight wrist-to-wrist forearm bridge in Passing Bawah front view
  if (
    evaluation.techniqueId === 'passing_bawah' &&
    config.viewAngle === 'depan' &&
    (landmarks[POSE_IDX.LEFT_WRIST]?.visibility ?? 0) > 0.35 &&
    (landmarks[POSE_IDX.RIGHT_WRIST]?.visibility ?? 0) > 0.35
  ) {
    const gapMetric = evaluation.metrics.find((m) => m.id === 'wrist_gap');
    const gapColor = STATUS_COLORS[gapMetric?.status ?? 'tidak_terlihat'].stroke;
    const lw = mapped[POSE_IDX.LEFT_WRIST];
    const rw = mapped[POSE_IDX.RIGHT_WRIST];
    ctx.strokeStyle = gapColor;
    ctx.lineWidth = Math.max(3, boneWidth * 0.8);
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(lw.x, lw.y);
    ctx.lineTo(rw.x, rw.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 1. Bones (skip low-confidence lower-leg guesses when cropped at bottom of laptop screen)
  const isLowerLegJoint = (idx: number) =>
    idx === POSE_IDX.LEFT_KNEE ||
    idx === POSE_IDX.RIGHT_KNEE ||
    idx === POSE_IDX.LEFT_ANKLE ||
    idx === POSE_IDX.RIGHT_ANKLE ||
    idx === POSE_IDX.LEFT_FOOT_INDEX ||
    idx === POSE_IDX.RIGHT_FOOT_INDEX;

  const jointVisibleEnough = (idx: number, pt: PosePoint | undefined) => {
    if (!pt) return false;
    const minVis = isLowerLegJoint(idx) ? 0.62 : 0.42;
    if ((pt.visibility ?? 1) < minVis) return false;
    if (isLowerLegJoint(idx) && pt.y > 0.945) return false;
    return true;
  };

  for (const [aIdx, bIdx] of SKELETON_BONES) {
    const a = landmarks[aIdx];
    const b = landmarks[bIdx];
    if (!jointVisibleEnough(aIdx, a) || !jointVisibleEnough(bIdx, b)) continue;

    const pA = mapped[aIdx];
    const pB = mapped[bIdx];

    const isArmBone =
      aIdx === POSE_IDX.LEFT_SHOULDER ||
      aIdx === POSE_IDX.RIGHT_SHOULDER ||
      aIdx === POSE_IDX.LEFT_ELBOW ||
      aIdx === POSE_IDX.RIGHT_ELBOW;

    // Outer contrast halo
    ctx.strokeStyle = 'rgba(11, 18, 32, 0.72)';
    ctx.lineWidth = boneWidth + 4;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();

    // Inner colored bone
    ctx.strokeStyle = isArmBone ? overallColor : '#E2E8F0';
    ctx.lineWidth = boneWidth;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
  }

  // 2. Angle arc protractors on evaluated joints
  if (config.showAngles) {
    for (const m of evaluation.metrics) {
      if (!m.angleTriplet || m.value === null) continue;
      const [aIdx, bIdx, cIdx] = m.angleTriplet;
      const pA = mapped[aIdx];
      const pB = mapped[bIdx];
      const pC = mapped[cIdx];
      if (
        !jointVisibleEnough(aIdx, landmarks[aIdx]) ||
        !jointVisibleEnough(bIdx, landmarks[bIdx]) ||
        !jointVisibleEnough(cIdx, landmarks[cIdx])
      ) {
        continue;
      }

      const ang1 = Math.atan2(pA.y - pB.y, pA.x - pB.x);
      const ang2 = Math.atan2(pC.y - pB.y, pC.x - pB.x);
      let diff = ang2 - ang1;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const arcRadius = Math.max(24, Math.min(48, width * 0.042));
      const pal = STATUS_COLORS[m.status];

      ctx.beginPath();
      ctx.moveTo(pB.x, pB.y);
      ctx.arc(pB.x, pB.y, arcRadius, ang1, ang1 + diff, diff < 0);
      ctx.closePath();
      ctx.fillStyle = pal.fill;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pB.x, pB.y, arcRadius, ang1, ang1 + diff, diff < 0);
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = Math.max(2.5, width * 0.003);
      ctx.stroke();

      if (config.showLabels) {
        // Place degree badge cleanly outward from body midline so it doesn't cover the chest/hands
        const shMidX =
          (mapped[POSE_IDX.LEFT_SHOULDER].x + mapped[POSE_IDX.RIGHT_SHOULDER].x) / 2;
        const outwardDir = pB.x >= shMidX ? 1 : -1;
        const midAng = ang1 + diff / 2;
        const lx =
          m.id === 'elbow' || m.id === 'arm_swing'
            ? pB.x + outwardDir * (arcRadius + 28)
            : pB.x + Math.cos(midAng) * (arcRadius + 24);
        const ly =
          m.id === 'elbow' || m.id === 'arm_swing'
            ? pB.y
            : pB.y + Math.sin(midAng) * (arcRadius + 24);
        const text = `${m.value}°`;
        const fontSize = Math.max(13, Math.min(19, width * 0.019));
        ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
        const tw = ctx.measureText(text).width;
        const bw = tw + 14;
        const bh = fontSize + 10;

        ctx.fillStyle = 'rgba(11, 18, 32, 0.9)';
        roundRectPath(ctx, lx - bw / 2, ly - bh / 2, bw, bh, 6);
        ctx.fill();
        ctx.strokeStyle = pal.stroke;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = pal.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, lx, ly + 1);
      }
    }
  }

  // 3. Joints
  for (const idx of KEY_JOINT_INDICES) {
    const pt = landmarks[idx];
    if (!jointVisibleEnough(idx, pt)) continue;
    const p = mapped[idx];
    const jointStatus = jointStatusMap.get(idx);
    const fill = jointStatus ? STATUS_COLORS[jointStatus].stroke : '#FFFFFF';
    const r = jointStatus ? jointRadius * 1.15 : jointRadius * 0.85;

    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 2.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11, 18, 32, 0.85)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws the teacher's uploaded photo/video reference pose as a translucent dashed golden ghost
 * automatically scaled and anchored to the live student's shoulder width & position so it fits
 * seamlessly on both laptop webcams and large classroom PID TVs.
 */
export function drawReferenceGhost(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  referencePose: ReferencePoseRecord,
  livePose: PosePoint[] | null,
  config: CalibrationConfig,
) {
  const ref = referencePose.landmarks;
  if (!ref || ref.length < 25) return;

  const isLowerLeg = (idx: number) =>
    idx === POSE_IDX.LEFT_KNEE ||
    idx === POSE_IDX.RIGHT_KNEE ||
    idx === POSE_IDX.LEFT_ANKLE ||
    idx === POSE_IDX.RIGHT_ANKLE ||
    idx === POSE_IDX.LEFT_FOOT_INDEX ||
    idx === POSE_IDX.RIGHT_FOOT_INDEX;

  const refVisible = (idx: number) => {
    const pt = ref[idx];
    if (!pt) return false;
    const minVis = isLowerLeg(idx) ? 0.6 : 0.4;
    if ((pt.visibility ?? 1) < minVis) return false;
    if (isLowerLeg(idx) && pt.y > 0.945) return false;
    return true;
  };

  // Map reference points into canvas space (matching current mirror setting)
  const rawRefPts = ref.map((pt) => mapLandmarkToCanvas(pt, width, height, config));

  // Anchor & scale ghost onto the live player's shoulder span when visible
  let transform = (p: { x: number; y: number }) => p;
  if (livePose) {
    const rSL = rawRefPts[POSE_IDX.LEFT_SHOULDER];
    const rSR = rawRefPts[POSE_IDX.RIGHT_SHOULDER];
    const lSLRaw = livePose[POSE_IDX.LEFT_SHOULDER];
    const lSRRaw = livePose[POSE_IDX.RIGHT_SHOULDER];
    if (
      rSL &&
      rSR &&
      lSLRaw &&
      lSRRaw &&
      (lSLRaw.visibility ?? 0) > 0.4 &&
      (lSRRaw.visibility ?? 0) > 0.4
    ) {
      const lSL = mapLandmarkToCanvas(lSLRaw, width, height, config);
      const lSR = mapLandmarkToCanvas(lSRRaw, width, height, config);

      const refMidX = (rSL.x + rSR.x) / 2;
      const refMidY = (rSL.y + rSR.y) / 2;
      const liveMidX = (lSL.x + lSR.x) / 2;
      const liveMidY = (lSL.y + lSR.y) / 2;

      const refSpan = Math.hypot(rSR.x - rSL.x, rSR.y - rSL.y);
      const liveSpan = Math.hypot(lSR.x - lSL.x, lSR.y - lSL.y);

      if (refSpan > 16 && liveSpan > 16) {
        const s = Math.max(0.55, Math.min(1.85, liveSpan / refSpan));
        transform = (p) => ({
          x: liveMidX + (p.x - refMidX) * s,
          y: liveMidY + (p.y - refMidY) * s,
        });
      }
    }
  }

  const pts = rawRefPts.map(transform);
  const boneWidth = Math.max(3, Math.min(6, width * 0.0045));

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([9, 7]);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.lineWidth = boneWidth;

  for (const [aIdx, bIdx] of SKELETON_BONES) {
    if (!refVisible(aIdx) || !refVisible(bIdx)) continue;
    const pA = pts[aIdx];
    const pB = pts[bIdx];
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
  }

  ctx.setLineDash([]);
  const ringR = Math.max(4.5, Math.min(8, width * 0.0065));
  for (const idx of KEY_JOINT_INDICES) {
    if (!refVisible(idx)) continue;
    const p = pts[idx];
    ctx.beginPath();
    ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Tiny "Acuan" label above head so teachers know which lines are the target pose
  const nose = refVisible(POSE_IDX.NOSE) ? pts[POSE_IDX.NOSE] : null;
  if (nose) {
    const fontSize = Math.max(11, Math.min(14, width * 0.013));
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const lx = nose.x;
    const ly = Math.max(fontSize + 10, nose.y - 26);
    const label = 'Acuan';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
    roundRectPath(ctx, lx - tw / 2 - 8, ly - fontSize - 6, tw + 16, fontSize + 8, 5);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.fillText(label, lx, ly - 1);
  }

  ctx.restore();
}

/**
 * Draws a clean volleyball court backdrop for Simulasi mode (facing net in front view).
 */
export function drawDemoBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  viewAngle: ViewAngle,
) {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(0.7, '#1E293B');
  grad.addColorStop(0.701, '#26364D');
  grad.addColorStop(1, '#182436');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (viewAngle === 'depan') {
    // Subtle volleyball net band across upper-mid background so incoming ball feels natural
    const netTop = height * 0.28;
    const netBottom = height * 0.40;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, netTop);
      ctx.lineTo(x, netBottom);
      ctx.stroke();
    }
    for (let y = netTop; y <= netBottom; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    // White top net tape
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, netTop);
    ctx.lineTo(width, netTop);
    ctx.stroke();

    // Perspective court lines radiating toward viewer
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width * 0.28, height * 0.7);
    ctx.lineTo(width * 0.05, height);
    ctx.moveTo(width * 0.72, height * 0.7);
    ctx.lineTo(width * 0.95, height);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.72);
    ctx.lineTo(width, height * 0.72);
    ctx.stroke();
  }

  // Floor baseline
  const floorLineY = height * 0.895;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width * 0.08, floorLineY);
  ctx.lineTo(width * 0.92, floorLineY);
  ctx.stroke();

  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
