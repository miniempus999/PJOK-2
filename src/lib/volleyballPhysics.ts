import type {
  CalibrationConfig,
  MetricStatus,
  PosePoint,
  TechniqueId,
  ViewAngle,
} from '../types/pjok';
import { mapLandmarkToCanvas, POSE_IDX } from './poseMapping';

export interface BallEvent {
  type: 'hit_ideal' | 'hit_weak' | 'miss';
  rally: number;
  feedbackText: string;
}

interface TrailPoint {
  x: number;
  y: number;
  r: number;
}

interface ImpactRipple {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
  label: string;
}

function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-4) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
}

/**
 * Interactive 2D volleyball physics engine with:
 * - Large unmistakable blue-and-yellow Mikasa-style volleyball
 * - Real camera-frame swing velocity memory (320ms peak upward swing!)
 * - Swept forearm/wrist segment collision (works reliably for Passing Bawah, Passing Atas, and Servis Bawah!)
 * - Self-anchored Servis Bawah toss right in front of the player's actual body position
 */
export class VolleyballGameEngine {
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;
  private spin = 0;
  private vSpin = 3.2;
  private radius = 48;
  private visualScale = 1;
  private state: 'waiting' | 'held' | 'incoming' | 'bounced' = 'waiting';
  private timer = 0.5;
  private holdElapsed = 0;
  private hitCooldown = 0;
  private trail: TrailPoint[] = [];
  private ripples: ImpactRipple[] = [];

  // True camera-frame wrist velocity tracking (decoupled from 60fps ball loop!)
  private lastSampleTs = 0;
  private prevLeftW: { x: number; y: number } | null = null;
  private prevRightW: { x: number; y: number } | null = null;
  private prevLeftTs = 0;
  private prevRightTs = 0;
  private sweepLeftFrom: { x: number; y: number } | null = null;
  private sweepRightFrom: { x: number; y: number } | null = null;
  private peakSwingUpSpeed = 0; // max upward speed of either hand (screen-heights/sec)
  private peakRightUpSpeed = 0; // dominant right-hand upward speed (screen-heights/sec)
  private peakSwingTimestamp = 0;
  private peakRightTimestamp = 0;

  public rally = 0;
  public hits = 0;
  public misses = 0;
  public swingPower = 0; // 0..1 readable HUD indicator

  private lastTossSide = 1;

  reset() {
    this.rally = 0;
    this.hits = 0;
    this.misses = 0;
    this.swingPower = 0;
    this.visualScale = 1;
    this.trail = [];
    this.ripples = [];
    this.state = 'waiting';
    this.timer = 0.3;
    this.holdElapsed = 0;
    this.hitCooldown = 0;
    this.lastSampleTs = 0;
    this.prevLeftW = null;
    this.prevRightW = null;
    this.prevLeftTs = 0;
    this.prevRightTs = 0;
    this.sweepLeftFrom = null;
    this.sweepRightFrom = null;
    this.peakSwingUpSpeed = 0;
    this.peakRightUpSpeed = 0;
    this.peakSwingTimestamp = 0;
    this.peakRightTimestamp = 0;
  }

  /**
   * Call ONLY when a NEW camera pose frame arrives so fast upward swings are
   * captured cleanly instead of being diluted to 0 by duplicate 60fps render frames.
   */
  recordPoseFrame(
    landmarks: PosePoint[] | null,
    width: number,
    height: number,
    config: CalibrationConfig,
    timestampSec: number,
  ) {
    if (!landmarks || width <= 0 || height <= 0) {
      this.prevLeftW = null;
      this.prevRightW = null;
      this.swingPower = Math.max(0, this.swingPower - 0.1);
      return;
    }

    const dt =
      this.lastSampleTs > 0 ? Math.min(0.2, Math.max(0.016, timestampSec - this.lastSampleTs)) : 0.033;
    this.lastSampleTs = timestampSec;

    const lw = landmarks[POSE_IDX.LEFT_WRIST];
    const rw = landmarks[POSE_IDX.RIGHT_WRIST];
    // Tolerate lower visibility during fast webcam motion blur (so swings aren't dropped!)
    const lwOk = lw && (lw.visibility ?? 0) > 0.18;
    const rwOk = rw && (rw.visibility ?? 0) > 0.18;

    let leftUp = 0;
    let rightUp = 0;
    const noiseFloor = 0.010; // ignore tiny stationary shimmer while keeping fast snaps intact

    if (lwOk) {
      const pl = mapLandmarkToCanvas(lw, width, height, config);
      if (this.prevLeftW && timestampSec - this.prevLeftTs < 0.25) {
        const segDt = Math.max(0.016, timestampSec - this.prevLeftTs);
        const dyNorm = (this.prevLeftW.y - pl.y) / height;
        if (dyNorm > noiseFloor) leftUp = dyNorm / segDt;
        this.sweepLeftFrom = this.prevLeftW;
      } else {
        this.sweepLeftFrom = null;
      }
      this.prevLeftW = pl;
      this.prevLeftTs = timestampSec;
    } else if (timestampSec - this.prevLeftTs > 0.16) {
      // Keep prev position briefly across 1-2 blurred frames!
      this.prevLeftW = null;
      this.sweepLeftFrom = null;
    }

    if (rwOk) {
      const pr = mapLandmarkToCanvas(rw, width, height, config);
      if (this.prevRightW && timestampSec - this.prevRightTs < 0.25) {
        const segDt = Math.max(0.016, timestampSec - this.prevRightTs);
        const dyNorm = (this.prevRightW.y - pr.y) / height;
        if (dyNorm > noiseFloor) rightUp = dyNorm / segDt;
        this.sweepRightFrom = this.prevRightW;
      } else {
        this.sweepRightFrom = null;
      }
      this.prevRightW = pr;
      this.prevRightTs = timestampSec;
    } else if (timestampSec - this.prevRightTs > 0.16) {
      this.prevRightW = null;
      this.sweepRightFrom = null;
    }

    const clampedLeft = Math.min(4.5, Math.max(0, leftUp));
    const clampedRight = Math.min(4.5, Math.max(0, rightUp));
    const clampedMax = Math.max(clampedLeft, clampedRight);

    // Remember peak upward swing over the last 500ms so fast follow-throughs on 24-30fps webcams count!
    if (clampedMax >= this.peakSwingUpSpeed || timestampSec - this.peakSwingTimestamp > 0.5) {
      this.peakSwingUpSpeed = clampedMax;
      this.peakSwingTimestamp = timestampSec;
    }
    if (clampedRight >= this.peakRightUpSpeed || timestampSec - this.peakRightTimestamp > 0.5) {
      this.peakRightUpSpeed = clampedRight;
      this.peakRightTimestamp = timestampSec;
    }

    // Smooth visual power bar (0 = still, 1 = strong upward volleyball swing)
    const targetPower = Math.min(1, Math.max(0, (clampedMax - 0.12) / 1.1));
    this.swingPower =
      targetPower > this.swingPower
        ? this.swingPower * 0.15 + targetPower * 0.85
        : this.swingPower * 0.84 + targetPower * 0.16;
  }

  private getHandAnchor(
    width: number,
    height: number,
    techniqueId: TechniqueId,
    landmarks: PosePoint[] | null,
    config?: CalibrationConfig,
  ): { x: number; y: number } {
    if (landmarks && config) {
      const lw = landmarks[POSE_IDX.LEFT_WRIST];
      const rw = landmarks[POSE_IDX.RIGHT_WRIST];
      const lS = landmarks[POSE_IDX.LEFT_SHOULDER];
      const rS = landmarks[POSE_IDX.RIGHT_SHOULDER];

      // In servis_bawah, ball ALWAYS rests in the non-dominant LEFT hand (right hand strikes!)
      if (techniqueId === 'servis_bawah' && lw && (lw.visibility ?? 0) > 0.32) {
        const pl = mapLandmarkToCanvas(lw, width, height, config);
        return { x: pl.x, y: pl.y - this.radius * 0.52 };
      }

      // In servis_atas, target high overhead right above the hitting shoulder/wrist
      if (techniqueId === 'servis_atas') {
        const nose = landmarks[POSE_IDX.NOSE];
        if (rS && (rS.visibility ?? 0) > 0.32) {
          const prS = mapLandmarkToCanvas(rS, width, height, config);
          return { x: prS.x + width * 0.02, y: Math.max(height * 0.14, prS.y - height * 0.24) };
        }
        if (nose && (nose.visibility ?? 0) > 0.35) {
          const pn = mapLandmarkToCanvas(nose, width, height, config);
          return { x: pn.x + width * 0.06, y: Math.max(height * 0.14, pn.y - height * 0.16) };
        }
        return { x: width * 0.56, y: height * 0.22 };
      }

      // Target midpoint of both wrists for incoming passing_bawah / passing_atas arcs
      if (lw && rw && (lw.visibility ?? 0) > 0.32 && (rw.visibility ?? 0) > 0.32) {
        const pl = mapLandmarkToCanvas(lw, width, height, config);
        const pr = mapLandmarkToCanvas(rw, width, height, config);
        return { x: (pl.x + pr.x) / 2, y: (pl.y + pr.y) / 2 - this.radius * 0.25 };
      }

      if (lS && rS && (lS.visibility ?? 0) > 0.35 && (rS.visibility ?? 0) > 0.35) {
        const pl = mapLandmarkToCanvas(lS, width, height, config);
        const pr = mapLandmarkToCanvas(rS, width, height, config);
        const shSpan = Math.max(height * 0.12, Math.abs(pr.x - pl.x));
        return {
          x: (pl.x + pr.x) / 2 + (techniqueId === 'servis_bawah' ? -shSpan * 0.25 : 0),
          y: (pl.y + pr.y) / 2 + shSpan * 0.65,
        };
      }
    }

    return {
      x: techniqueId === 'servis_bawah' ? width * 0.42 : width * 0.5,
      y: height * 0.54,
    };
  }

  tossNow(
    width: number,
    height: number,
    techniqueId: TechniqueId,
    viewAngle: ViewAngle,
    landmarks?: PosePoint[] | null,
    config?: CalibrationConfig,
  ) {
    this.radius = Math.max(40, Math.min(72, height * 0.088));
    this.visualScale = 1;
    this.trail = [];
    this.hitCooldown = 0;
    this.holdElapsed = 0;
    this.state = 'incoming';
    this.lastTossSide = this.lastTossSide * -1;

    const hand = this.getHandAnchor(width, height, techniqueId, landmarks ?? null, config);

    if (viewAngle === 'samping') {
      this.x = width * 0.96;
      this.y = techniqueId === 'passing_atas' ? height * 0.14 : height * 0.28;
      this.vx = -width * 0.28;
      this.vy = -height * 0.16;
      this.vSpin = -4.2;
    } else if (techniqueId === 'servis_bawah') {
      // Toss gently straight up right out of the player's LEFT hand so the RIGHT hand can strike it cleanly
      this.x = hand.x;
      this.y = hand.y;
      this.vx = width * 0.03; // drift slightly toward player's center/right swing path
      this.vy = -height * 0.34;
      this.vSpin = 2.0;
    } else if (techniqueId === 'servis_atas') {
      // Automatic overhead toss high above the player's hitting shoulder/head
      this.x = hand.x;
      this.y = Math.max(height * 0.30, hand.y + height * 0.14);
      this.vx = 0;
      this.vy = -height * 0.42;
      this.vSpin = 2.6;
    } else if (techniqueId === 'passing_bawah') {
      // Auto-toss on a smooth parabolic arc from upper corner straight to the player's forearms
      const gravity = height * 0.6;
      const startX = width * (0.5 + this.lastTossSide * 0.32);
      const startY = height * 0.14;
      const targetY = Math.max(height * 0.45, Math.min(height * 0.76, hand.y + this.radius * 0.25));
      const initVy = -height * 0.14;
      const flightTime = Math.max(
        0.55,
        (-initVy + Math.sqrt(Math.max(0, initVy * initVy + 2 * gravity * (targetY - startY)))) /
          gravity,
      );
      this.x = startX;
      this.y = startY;
      this.vx = (hand.x - startX) / flightTime;
      this.vy = initVy;
      this.vSpin = this.lastTossSide * 3.4;
    } else {
      // passing_atas: high arc from upper corner toward player's forehead
      const startX = width * (0.5 + this.lastTossSide * 0.3);
      this.x = startX;
      this.y = height * 0.06;
      this.vx = (hand.x - startX) * 0.85;
      this.vy = -height * 0.06;
      this.vSpin = this.lastTossSide * 3.6;
    }
  }

  private getTargetRing(
    width: number,
    height: number,
    techniqueId: TechniqueId,
    landmarks: PosePoint[] | null,
    config: CalibrationConfig,
  ): { x: number; y: number; r: number } {
    if (landmarks) {
      const lw = landmarks[POSE_IDX.LEFT_WRIST];
      const rw = landmarks[POSE_IDX.RIGHT_WRIST];
      const lwOk = lw && (lw.visibility ?? 0) > 0.35;
      const rwOk = rw && (rw.visibility ?? 0) > 0.35;

      if (techniqueId === 'passing_atas') {
        const nose = landmarks[POSE_IDX.NOSE];
        if (lwOk && rwOk) {
          const pl = mapLandmarkToCanvas(lw, width, height, config);
          const pr = mapLandmarkToCanvas(rw, width, height, config);
          return { x: (pl.x + pr.x) / 2, y: (pl.y + pr.y) / 2, r: this.radius * 0.98 };
        }
        if (nose && (nose.visibility ?? 0) > 0.45) {
          const pn = mapLandmarkToCanvas(nose, width, height, config);
          return { x: pn.x, y: Math.max(height * 0.12, pn.y - height * 0.14), r: this.radius * 0.92 };
        }
      } else if (techniqueId === 'servis_atas') {
        const rS = landmarks[POSE_IDX.RIGHT_SHOULDER];
        if (rS && (rS.visibility ?? 0) > 0.35) {
          const prS = mapLandmarkToCanvas(rS, width, height, config);
          return {
            x: prS.x + width * 0.02,
            y: Math.max(height * 0.14, prS.y - height * 0.22),
            r: this.radius * 1.02,
          };
        }
      } else if (techniqueId === 'servis_bawah') {
        // Show hit zone around player's LEFT hand (where the ball rests)
        if (lwOk) {
          const pl = mapLandmarkToCanvas(lw, width, height, config);
          return { x: pl.x, y: pl.y - this.radius * 0.52, r: this.radius * 1.05 };
        }
      } else if (lwOk && rwOk) {
        const pl = mapLandmarkToCanvas(lw, width, height, config);
        const pr = mapLandmarkToCanvas(rw, width, height, config);
        return { x: (pl.x + pr.x) / 2, y: (pl.y + pr.y) / 2 - this.radius * 0.15, r: this.radius * 0.95 };
      }
    }

    return {
      x: techniqueId === 'servis_bawah' ? width * 0.42 : width * 0.5,
      y: techniqueId === 'passing_atas' ? height * 0.22 : height * 0.58,
      r: this.radius * 0.95,
    };
  }

  /**
   * Checks real swept collision against the player's hands/forearms.
   * For servis_bawah, only the dominant RIGHT hand/forearm counts as the striker!
   */
  private checkCollision(
    width: number,
    height: number,
    techniqueId: TechniqueId,
    landmarks: PosePoint[] | null,
    config: CalibrationConfig,
  ): boolean {
    if (!landmarks) return false;
    const lw = landmarks[POSE_IDX.LEFT_WRIST];
    const rw = landmarks[POSE_IDX.RIGHT_WRIST];
    const le = landmarks[POSE_IDX.LEFT_ELBOW];
    const re = landmarks[POSE_IDX.RIGHT_ELBOW];

    const lwOk = lw && (lw.visibility ?? 0) > 0.18;
    const rwOk = rw && (rw.visibility ?? 0) > 0.18;
    const hitRadius = this.radius * 1.28;

    if (techniqueId === 'servis_bawah' || techniqueId === 'servis_atas') {
      // Dominant RIGHT forearm/hand + swept path between frames (prevents tunneling on fast swings!)
      if (rwOk) {
        const pr = mapLandmarkToCanvas(rw, width, height, config);
        if (Math.hypot(this.x - pr.x, this.y - pr.y) <= hitRadius * 1.15) return true;
        if (
          this.sweepRightFrom &&
          pointToSegmentDistance(
            this.x,
            this.y,
            this.sweepRightFrom.x,
            this.sweepRightFrom.y,
            pr.x,
            pr.y,
          ) <= hitRadius * 1.15
        ) {
          return true;
        }
        if (re && (re.visibility ?? 0) > 0.22) {
          const pe = mapLandmarkToCanvas(re, width, height, config);
          if (pointToSegmentDistance(this.x, this.y, pe.x, pe.y, pr.x, pr.y) <= hitRadius * 1.1) {
            return true;
          }
        }
      }
      return false;
    }

    if (techniqueId === 'passing_atas') {
      if (lwOk && rwOk) {
        const pl = mapLandmarkToCanvas(lw, width, height, config);
        const pr = mapLandmarkToCanvas(rw, width, height, config);
        const midDist = Math.hypot(this.x - (pl.x + pr.x) / 2, this.y - (pl.y + pr.y) / 2);
        return (
          midDist <= hitRadius * 1.2 ||
          pointToSegmentDistance(this.x, this.y, pl.x, pl.y, pr.x, pr.y) <= hitRadius
        );
      }
      return false;
    }

    // Passing bawah: bridge between both wrists, both forearms, AND swept inter-frame paths
    if (lwOk && rwOk) {
      const pl = mapLandmarkToCanvas(lw, width, height, config);
      const pr = mapLandmarkToCanvas(rw, width, height, config);
      if (pointToSegmentDistance(this.x, this.y, pl.x, pl.y, pr.x, pr.y) <= hitRadius * 1.15) {
        return true;
      }
    }
    if (lwOk) {
      const pl = mapLandmarkToCanvas(lw, width, height, config);
      if (
        this.sweepLeftFrom &&
        pointToSegmentDistance(
          this.x,
          this.y,
          this.sweepLeftFrom.x,
          this.sweepLeftFrom.y,
          pl.x,
          pl.y,
        ) <= hitRadius * 1.12
      ) {
        return true;
      }
      if (le && (le.visibility ?? 0) > 0.22) {
        const pe = mapLandmarkToCanvas(le, width, height, config);
        if (pointToSegmentDistance(this.x, this.y, pe.x, pe.y, pl.x, pl.y) <= hitRadius) return true;
      }
    }
    if (rwOk) {
      const pr = mapLandmarkToCanvas(rw, width, height, config);
      if (
        this.sweepRightFrom &&
        pointToSegmentDistance(
          this.x,
          this.y,
          this.sweepRightFrom.x,
          this.sweepRightFrom.y,
          pr.x,
          pr.y,
        ) <= hitRadius * 1.12
      ) {
        return true;
      }
      if (re && (re.visibility ?? 0) > 0.22) {
        const pe = mapLandmarkToCanvas(re, width, height, config);
        if (pointToSegmentDistance(this.x, this.y, pe.x, pe.y, pr.x, pr.y) <= hitRadius) return true;
      }
    }
    return false;
  }

  private evaluateAndLaunch(
    width: number,
    height: number,
    gravity: number,
    techniqueId: TechniqueId,
    landmarks: PosePoint[] | null,
    config: CalibrationConfig,
    evalStatus: MetricStatus | null,
    primaryFeedback: string,
    swingSpeed: number,
  ): BallEvent {
    const isRallyMode = techniqueId === 'passing_atas';
    const isIdeal = evalStatus === 'ideal';
    const isNear = evalStatus === 'hampir';

    // Real physical swing tiers (NO swing MUST look totally different from swinging!)
    const noSwing = swingSpeed < 0.32;
    const weakSwing = swingSpeed >= 0.32 && swingSpeed < 0.52;
    const goodSwing = swingSpeed >= 0.52;
    const power = Math.min(1, Math.max(0, (swingSpeed - 0.52) / 0.8));

    this.hitCooldown = 0.42;
    this.state = 'bounced';
    this.hits += 1;

    if (noSwing) {
      // Stationary contact: ball barely plops off the wrists and drops straight down!
      this.rally = 0;
      const dir = this.x >= width * 0.5 ? 1 : -1;
      this.vy = -height * 0.22;
      this.vx = dir * width * 0.1;
      this.vSpin = dir * 2.5;
      this.ripples.push({
        x: this.x,
        y: this.y,
        r: this.radius * 0.55,
        color: '#EF4444',
        alpha: 0.95,
        label: 'AYUNKAN TANGAN!',
      });
      return {
        type: 'hit_weak',
        rally: 0,
        feedbackText: 'Tangan diam! Ayunkan lengan ke atas saat menyentuh bola.',
      };
    }

    if (weakSwing || (!isIdeal && !isNear)) {
      // Weak swing OR poor form: low short pop / off-angle deflection, does not count as success
      this.rally = 0;
      const dir = this.x >= width * 0.5 ? 1 : -1;
      this.vy = -height * (0.42 + (weakSwing ? (swingSpeed - 0.32) * 0.6 : 0.12));
      this.vx = dir * width * (weakSwing ? 0.18 : 0.38);
      this.vSpin = dir * 6.8;
      this.ripples.push({
        x: this.x,
        y: this.y,
        r: this.radius * 0.58,
        color: '#F59E0B',
        alpha: 0.95,
        label: weakSwing ? 'AYUN LEBIH KUAT!' : 'KOREKSI POSTUR!',
      });
      return {
        type: 'hit_weak',
        rally: 0,
        feedbackText: weakSwing ? 'Ayunan kurang kuat! Ayun lebih tinggi.' : primaryFeedback,
      };
    }

    // Good swing + solid form -> powerful launch scaled by real swing speed!
    this.rally += 1;

    if (techniqueId === 'servis_bawah' || techniqueId === 'servis_atas') {
      this.vy = -height * (0.98 + power * 0.36);
      this.vx = (width * 0.5 - this.x) * 0.35 + (Math.random() - 0.5) * width * 0.08;
      this.vSpin = 5.4 + power * 3.0;
    } else if (techniqueId === 'passing_bawah') {
      // Successful passing bawah flies high & forward (toward upper center / net) and never returns
      this.vy = -height * (0.98 + power * 0.32);
      this.vx = (width * 0.5 - this.x) * 0.42;
      this.vSpin = (this.x >= width * 0.5 ? -1 : 1) * (4.8 + power * 2.2);
    } else {
      // passing_atas continuous self-rally arc
      let targetX = width * 0.5;
      if (landmarks) {
        const lS = landmarks[POSE_IDX.LEFT_SHOULDER];
        const rS = landmarks[POSE_IDX.RIGHT_SHOULDER];
        if (lS && rS && (lS.visibility ?? 0) > 0.35 && (rS.visibility ?? 0) > 0.35) {
          const pl = mapLandmarkToCanvas(lS, width, height, config);
          const pr = mapLandmarkToCanvas(rS, width, height, config);
          targetX = (pl.x + pr.x) / 2;
        }
      }
      const safeTargetX = Math.max(
        width * 0.24,
        Math.min(width * 0.76, targetX + (Math.random() - 0.5) * width * 0.06),
      );
      const apexY = this.radius * 0.9;
      const riseHeight = Math.max(height * 0.28, this.y - apexY);
      const bounceSpeed = Math.sqrt(2 * gravity * riseHeight) * (0.98 + power * 0.14);
      const airTime = Math.max(0.85, (2 * bounceSpeed) / gravity);

      this.vy = -bounceSpeed;
      this.vx = (safeTargetX - this.x) / airTime;
      this.vSpin = (Math.random() > 0.5 ? 1 : -1) * 4.4;
    }

    this.ripples.push({
      x: this.x,
      y: this.y,
      r: this.radius * 0.6,
      color: '#10B981',
      alpha: 0.95,
      label:
        techniqueId === 'passing_bawah'
          ? goodSwing && this.rally >= 2
            ? `SUKSES ${this.rally}!`
            : 'PASSING BAGUS!'
          : techniqueId === 'servis_atas'
            ? this.rally >= 2
              ? `SERVIS ATAS ${this.rally}!`
              : 'SERVIS ATAS BAGUS!'
            : techniqueId === 'servis_bawah'
              ? this.rally >= 2
                ? `SERVIS ${this.rally}!`
                : 'SERVIS BAGUS!'
              : isRallyMode && this.rally >= 2
                ? `RALI ${this.rally}!`
                : 'AYUNAN BAGUS!',
    });

    return {
      type: 'hit_ideal',
      rally: this.rally,
      feedbackText:
        techniqueId === 'passing_bawah'
          ? 'Mantap! Bola melambung ke depan'
          : techniqueId === 'servis_atas'
            ? 'Mantap! Servis atas melaju ke depan'
            : techniqueId === 'servis_bawah'
              ? 'Mantap! Servis kanan berhasil'
              : 'Mantap! Siap passing lagi',
    };
  }

  step(
    dt: number,
    width: number,
    height: number,
    techniqueId: TechniqueId,
    viewAngle: ViewAngle,
    landmarks: PosePoint[] | null,
    config: CalibrationConfig,
    evalStatus: MetricStatus | null,
    primaryFeedback: string,
    enabled: boolean,
    nowSec: number,
  ): BallEvent | null {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.radius = Math.max(40, Math.min(72, height * 0.088));

    // Decay swing speed memory cleanly between camera frames (520ms window for low-fps webcams)
    if (nowSec - this.peakSwingTimestamp > 0.52) {
      this.peakSwingUpSpeed = Math.max(0, this.peakSwingUpSpeed * 0.85);
    }
    if (nowSec - this.peakRightTimestamp > 0.52) {
      this.peakRightUpSpeed = Math.max(0, this.peakRightUpSpeed * 0.85);
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += safeDt * width * 0.25;
      rp.alpha -= safeDt * 1.85;
      if (rp.alpha <= 0) this.ripples.splice(i, 1);
    }

    if (!enabled) return null;
    if (this.hitCooldown > 0) this.hitCooldown -= safeDt;

    const gravity =
      height *
      (techniqueId === 'servis_bawah'
        ? 0.38
        : techniqueId === 'servis_atas'
          ? 0.44
          : techniqueId === 'passing_atas'
            ? 0.5
            : 0.6);

    if (this.state === 'waiting') {
      this.timer -= safeDt;
      if (this.timer <= 0) {
        if (viewAngle === 'depan' && techniqueId === 'servis_bawah') {
          this.state = 'held';
          this.holdElapsed = 0;
          this.visualScale = 1;
          this.trail = [];
        } else {
          this.tossNow(width, height, techniqueId, viewAngle, landmarks, config);
        }
      }
      return null;
    }

    if (this.state === 'held') {
      const hand = this.getHandAnchor(width, height, techniqueId, landmarks, config);
      this.x = hand.x;
      this.y = hand.y;
      this.vx = 0;
      this.vy = 0;
      this.holdElapsed += safeDt;

      if (techniqueId === 'servis_bawah' && viewAngle === 'depan') {
        // Ball stays resting in LEFT hand until the dominant RIGHT arm swings upward through it!
        if (this.holdElapsed > 0.25 && this.hitCooldown <= 0 && this.peakRightUpSpeed >= 0.42) {
          const hitByRight = this.checkCollision(width, height, techniqueId, landmarks, config);
          if (hitByRight || this.peakRightUpSpeed >= 0.58) {
            return this.evaluateAndLaunch(
              width,
              height,
              gravity,
              techniqueId,
              landmarks,
              config,
              evalStatus,
              primaryFeedback,
              this.peakRightUpSpeed,
            );
          }
        }
      } else {
        // Only servis_bawah stays held; auto-toss anything else immediately
        this.tossNow(width, height, techniqueId, viewAngle, landmarks, config);
      }
      return null;
    }

    this.vy += gravity * safeDt;
    this.x += this.vx * safeDt;
    this.y += this.vy * safeDt;
    this.spin += this.vSpin * safeDt;

    // On a successful passing_bawah / servis_bawah, grow the ball slightly as it flies UP & FORWARD
    if (this.state === 'bounced' && techniqueId !== 'passing_atas' && this.vy < -height * 0.35) {
      this.visualScale = Math.min(1.85, this.visualScale + safeDt * 1.1);
    }

    const drawRadius = this.radius * this.visualScale;
    this.trail.push({ x: this.x, y: this.y, r: drawRadius });
    if (this.trail.length > 11) this.trail.shift();

    const isRallyMode = techniqueId === 'passing_atas';
    if (isRallyMode && this.state === 'bounced' && this.vy >= height * 0.06) {
      this.state = 'incoming';
    }

    let event: BallEvent | null = null;

    // Wait until ball has begun descending after a self-toss before allowing hit detection
    const canHit = this.state === 'incoming' && this.hitCooldown <= 0 && this.vy > -height * 0.06;
    if (canHit) {
      const hit = this.checkCollision(width, height, techniqueId, landmarks, config);
      if (hit) {
        const swingSpeed =
          techniqueId === 'servis_bawah' || techniqueId === 'servis_atas'
            ? Math.max(this.peakRightUpSpeed, this.peakSwingUpSpeed * 0.85)
            : this.peakSwingUpSpeed;
        event = this.evaluateAndLaunch(
          width,
          height,
          gravity,
          techniqueId,
          landmarks,
          config,
          evalStatus,
          primaryFeedback,
          swingSpeed,
        );
      }
    }

    const exitsTopOut =
      !isRallyMode &&
      this.state === 'bounced' &&
      this.y < -drawRadius * 1.15 &&
      this.vy < 0;

    if (
      this.y > height + drawRadius * 1.4 ||
      this.x < -drawRadius * 2 ||
      this.x > width + drawRadius * 2 ||
      exitsTopOut
    ) {
      if (this.state === 'incoming') {
        this.misses += 1;
        this.rally = 0;
        event = {
          type: 'miss',
          rally: 0,
          feedbackText:
            techniqueId === 'servis_bawah'
              ? 'Ayunkan tangan kanan ke bola!'
              : 'Terlewat! Arahkan tangan ke bola',
        };
      }
      this.state = 'waiting';
      this.timer = 0.55;
      this.visualScale = 1;
      this.trail = [];
    }

    return event;
  }

  draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    techniqueId: TechniqueId,
    landmarks: PosePoint[] | null,
    config: CalibrationConfig,
    enabled: boolean,
  ) {
    if (!enabled) return;
    ctx.save();

    const target = this.getTargetRing(width, height, techniqueId, landmarks, config);
    if (this.state === 'incoming' || this.state === 'waiting') {
      const dist = Math.hypot(this.x - target.x, this.y - target.y);
      const near = this.state === 'incoming' && dist < this.radius * 3.4;
      ctx.beginPath();
      ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2);
      ctx.strokeStyle = near ? 'rgba(16, 185, 129, 0.9)' : 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = near ? 3.5 : 2;
      ctx.setLineDash(near ? [] : [8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const rp of this.ripples) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, rp.alpha);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.font = `700 ${Math.max(18, Math.round(height * 0.038))}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(11, 18, 32, 0.88)';
      ctx.lineWidth = 5;
      ctx.strokeText(rp.label, rp.x, rp.y - rp.r * 0.45);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(rp.label, rp.x, rp.y - rp.r * 0.45);
      ctx.restore();
    }

    if (this.state === 'waiting') {
      ctx.restore();
      return;
    }

    if (this.state === 'held') {
      // Soft pulsing readiness ring around the ball resting in the player's hand
      const pulse = 1 + Math.sin(this.holdElapsed * 6) * 0.08;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 1.18 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      drawMikasaVolleyball(ctx, this.x, this.y, this.radius, 0);

      const hint = 'Ayun tangan kanan!';
      ctx.font = `700 ${Math.max(14, Math.round(height * 0.025))}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.strokeStyle = 'rgba(11, 18, 32, 0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(hint, this.x, this.y - this.radius * 1.28);
      ctx.fillStyle = '#FEF08A';
      ctx.fillText(hint, this.x, this.y - this.radius * 1.28);

      ctx.restore();
      return;
    }

    for (let i = 0; i < this.trail.length - 1; i++) {
      const pt = this.trail[i];
      const frac = (i + 1) / this.trail.length;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * (0.35 + frac * 0.45), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(250, 204, 21, ${frac * 0.22})`;
      ctx.fill();
    }

    drawMikasaVolleyball(ctx, this.x, this.y, this.radius * this.visualScale, this.spin);

    // Subtle top-edge marker only for returning passing_atas rally balls
    if (techniqueId === 'passing_atas' && this.y < -this.radius * 0.35) {
      const markerX = Math.max(40, Math.min(width - 40, this.x));
      ctx.beginPath();
      ctx.moveTo(markerX, 16);
      ctx.lineTo(markerX - 12, 34);
      ctx.lineTo(markerX + 12, 34);
      ctx.closePath();
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}

export function drawMikasaVolleyball(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rotationRad: number,
) {
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.45)';
  ctx.shadowBlur = Math.max(12, r * 0.35);
  ctx.shadowOffsetY = Math.max(4, r * 0.12);

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#FACC15';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.clip();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotationRad);

  ctx.fillStyle = '#1D4ED8';
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(r * 0.55, -r * 0.18, r * 1.05, -r * 0.42);
    ctx.arc(0, 0, r * 1.08, -0.4, 0.48);
    ctx.quadraticCurveTo(r * 0.42, r * 0.25, 0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = Math.max(1.8, r * 0.048);
    ctx.beginPath();
    ctx.moveTo(-r * 0.05, 0);
    ctx.quadraticCurveTo(r * 0.5, -r * 0.18, r * 1.05, -r * 0.42);
    ctx.stroke();

    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = Math.max(1.2, r * 0.035);
    ctx.beginPath();
    ctx.moveTo(r * 0.15, r * 0.06);
    ctx.quadraticCurveTo(r * 0.55, r * 0.16, r * 0.95, r * 0.06);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  const shade = ctx.createRadialGradient(
    x - r * 0.34,
    y - r * 0.34,
    r * 0.08,
    x,
    y,
    r,
  );
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  shade.addColorStop(0.32, 'rgba(255, 255, 255, 0.05)');
  shade.addColorStop(0.75, 'rgba(15, 23, 42, 0.12)');
  shade.addColorStop(1, 'rgba(15, 23, 42, 0.48)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.beginPath();
  ctx.arc(x, y, r - 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
