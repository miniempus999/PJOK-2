import * as THREE from 'three';
import {
  COURT_DIMENSIONS,
  FEINT_META_MAP,
  getPlayerCaption,
  PASSING_META_MAP,
  SERVE_META_MAP,
  SPIKE_META_MAP,
  type FeintTechniqueId,
  type PassingTechniqueId,
  type PlayerTokenData,
  type RallyMode,
  type ServeTechniqueId,
  type SpikeTechniqueId,
  type TeamSide,
} from './courtData';
import type { PlayerAthleteRig } from './court3dBuilder';

export type ActionPoseType =
  | 'idle'
  | 'ready'
  | 'servis_bawah_toss'
  | 'servis_bawah'
  | 'servis_toss'
  | 'servis'
  | 'jump_serve_toss'
  | 'jump_serve'
  | 'passing'
  | 'passing_atas'
  | 'dig'
  | 'tosser'
  | 'setter_dump'
  | 'approach_jump'
  | 'fake_jump'
  | 'smash'
  | 'tip_touch'
  | 'block_prep'
  | 'block';

export interface RallySubOptions {
  serve?: ServeTechniqueId;
  passing?: PassingTechniqueId;
  spike?: SpikeTechniqueId;
  feint?: FeintTechniqueId;
}

export interface RallyPhase {
  label: string;
  caption: string;
  duration: number;
  /** Player initiating / releasing the ball at localT = 0 */
  actorId: string;
  actorPose: ActionPoseType;
  actorMoveTo?: { x: number; z: number };
  /** Player receiving / meeting the ball right at localT = 1.0 */
  receiverId?: string;
  receiverPose?: ActionPoseType;
  receiverMoveTo?: { x: number; z: number };
  /** Optional third actor (opposing blocker syncing jump with smash) */
  blockerId?: string;
  blockerPose?: ActionPoseType;
  blockerMoveTo?: { x: number; z: number };
  /** Optional fourth actor (decoy attacker for fake/tipuan plays!) */
  decoyId?: string;
  decoyPose?: ActionPoseType;
  decoyMoveTo?: { x: number; z: number };
  ballStart: { x: number; y: number; z: number };
  ballEnd: { x: number; y: number; z: number };
  ballPeakY: number;
  arcColor: number;
  showGuide?: boolean;
  /** TRUE for hard smashes & jump serves: razor-sharp straight downward attacking laser (NO balloon parabola!) */
  isStraightDrive?: boolean;
  /** Subtle gravity curve downward/sag for straight drives (in meters) */
  driveSagY?: number;
  /** Subtle lateral float wobble for jump float serve */
  floatWobble?: boolean;
  isPointEnd?: TeamSide;
  bounceFloor?: boolean;
  isToss?: boolean;
}

export interface RallySequence {
  phases: RallyPhase[];
  totalDuration: number;
}

const BALL_RADIUS = 0.23;

function pickPlayer(
  players: PlayerTokenData[],
  team: TeamSide,
  preferredRoles: string[],
  fallbackPick: (list: PlayerTokenData[]) => PlayerTokenData | undefined,
  excludeIds: string[] = [],
): PlayerTokenData | null {
  const allSide = players.filter((p) => p.team === team);
  if (allSide.length === 0) return null;
  const filtered = allSide.filter((p) => !excludeIds.includes(p.id));
  const pool = filtered.length > 0 ? filtered : allSide;
  for (const r of preferredRoles) {
    const found = pool.find((p) => p.roleCode === r);
    if (found) return found;
  }
  return fallbackPick(pool) ?? pool[0];
}

function clampCourtSpot(x: number, z: number, team: TeamSide): { x: number; z: number } {
  const maxX = COURT_DIMENSIONS.halfWidth + 1.4;
  const maxZ = COURT_DIMENSIONS.halfLength + 1.9;
  const cx = THREE.MathUtils.clamp(x, -maxX, maxX);
  const cz =
    team === 'biru'
      ? THREE.MathUtils.clamp(z, 0.85, maxZ)
      : THREE.MathUtils.clamp(z, -maxZ, -0.85);
  return { x: cx, z: cz };
}

/**
 * Guarantees a parabolic path clears netHeight + BALL_RADIUS + clearance at z = 0.
 */
function ensureNetClearance(
  start: { x: number; y: number; z: number },
  end: { x: number; y: number; z: number },
  desiredPeakY: number,
  netHeight: number,
  clearance = 0.34,
): number {
  const minPeak = Math.max(desiredPeakY, Math.max(start.y, end.y) + 0.16);
  if (start.z * end.z >= 0) return minPeak;
  const tNet = -start.z / (end.z - start.z);
  if (tNet <= 0.04 || tNet >= 0.96) return minPeak;
  const linAtNet = start.y + (end.y - start.y) * tNet;
  const midLin = (start.y + end.y) * 0.5;
  const reqYAtNet = netHeight + BALL_RADIUS + clearance;
  const k = 4 * tNet * (1 - tNet);
  if (k <= 0.01) return minPeak;
  const requiredPeak = midLin + (reqYAtNet - linAtNet) / k;
  return Math.max(minPeak, requiredPeak);
}

/**
 * Raises ONLY the hitting height (never adds a loopy parabola hump!) so a straight
 * downward smash line cleanly clears the top tape of the net.
 */
function ensureStraightSmashHeight(
  start: { x: number; y: number; z: number },
  end: { x: number; y: number; z: number },
  netHeight: number,
  clearance = 0.16,
): { x: number; y: number; z: number } {
  if (start.z * end.z >= 0) return start;
  const tNet = -start.z / (end.z - start.z);
  if (tNet <= 0.02 || tNet >= 0.98) return start;
  const yAtNet = start.y + (end.y - start.y) * tNet;
  const minAtNet = netHeight + BALL_RADIUS + clearance;
  if (yAtNet >= minAtNet) return start;
  const neededStartY = end.y + (minAtNet - end.y) / (1 - tNet);
  return { x: start.x, y: Math.max(start.y, neededStartY), z: start.z };
}

function buildSetAndSpikeSpots(
  tosser: PlayerTokenData,
  spiker: PlayerTokenData,
): { setSpot: { x: number; z: number }; spikeSpot: { x: number; z: number } } {
  const sign = spiker.team === 'biru' ? 1 : -1;
  const spikeX = THREE.MathUtils.clamp(spiker.x, -3.2, 3.2);
  const spikeSpot = { x: spikeX, z: sign * 1.38 };

  let setX = THREE.MathUtils.clamp(tosser.x, -2.0, 2.0);
  if (Math.abs(setX - spikeX) < 2.2) {
    setX = spikeX <= 0 ? Math.min(2.35, spikeX + 2.45) : Math.max(-2.35, spikeX - 2.45);
  }
  const setSpot = { x: setX, z: sign * 1.75 };
  return { setSpot, spikeSpot };
}

export function buildRallySequence(
  mode: RallyMode,
  players: PlayerTokenData[],
  netHeight: number,
  options: RallySubOptions = {},
): RallySequence | null {
  const serveTech: ServeTechniqueId = options.serve ?? 'atas';
  const passTech: PassingTechniqueId = options.passing ?? 'bawah';
  const spikeTech: SpikeTechniqueId = options.spike ?? 'open';
  const feintTech: FeintTechniqueId = options.feint ?? 'tip_dink';

  const serverBiru = pickPlayer(players, 'biru', ['SV', 'S'], (l) => l.find((p) => p.number === 1) ?? l[0]);
  const tosserOranye = pickPlayer(
    players,
    'oranye',
    ['S', 'OP'],
    (l) => [...l].sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0],
  );
  const spikerOranye = pickPlayer(
    players,
    'oranye',
    ['OH', 'OP'],
    (l) => [...l].sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0],
    tosserOranye ? [tosserOranye.id] : [],
  );
  const receiverOranye = pickPlayer(
    players,
    'oranye',
    ['L', 'OH', 'AR'],
    (l) => [...l].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0],
    tosserOranye ? [tosserOranye.id] : [],
  );

  const tosserBiru = pickPlayer(
    players,
    'biru',
    ['S', 'OP'],
    (l) => [...l].sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0],
  );
  const spikerBiru = pickPlayer(
    players,
    'biru',
    ['OH', 'OP'],
    (l) => [...l].sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0],
    tosserBiru ? [tosserBiru.id] : [],
  );
  const receiverBiru = pickPlayer(
    players,
    'biru',
    ['L', 'OH', 'AR'],
    (l) => [...l].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0],
    tosserBiru ? [tosserBiru.id] : [],
  );
  const blockerBiru = pickPlayer(
    players,
    'biru',
    ['MB', 'OP', 'OH'],
    (l) => [...l].sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0],
    tosserBiru ? [tosserBiru.id] : [],
  );
  const blockerOranye = pickPlayer(
    players,
    'oranye',
    ['MB', 'OP', 'OH'],
    (l) => [...l].sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0],
    tosserOranye ? [tosserOranye.id] : [],
  );
  const rightAttackerBiru = pickPlayer(
    players,
    'biru',
    ['OP', 'OH', 'MB'],
    (l) => l[0],
    tosserBiru && spikerBiru ? [tosserBiru.id, spikerBiru.id] : [],
  );

  if (
    !serverBiru ||
    !receiverOranye ||
    !tosserOranye ||
    !spikerOranye ||
    !blockerBiru ||
    !receiverBiru ||
    !tosserBiru ||
    !spikerBiru ||
    !blockerOranye
  ) {
    return null;
  }

  const serveSpot = clampCourtSpot(serverBiru.x, 9.45, 'biru');
  const oranyeTactics = buildSetAndSpikeSpots(tosserOranye, spikerOranye);
  const biruTactics = buildSetAndSpikeSpots(tosserBiru, spikerBiru);

  const blockBiruSpot = { x: oranyeTactics.spikeSpot.x, z: 0.88 };
  const blockOranyeSpot = { x: biruTactics.spikeSpot.x, z: -0.88 };

  const serveHoldPt = { x: serveSpot.x - 0.14, y: 1.34, z: serveSpot.z - 0.34 };
  const serveHitPt = { x: serveSpot.x + 0.14, y: 2.52, z: serveSpot.z - 0.32 };
  const recOranyeSpot = clampCourtSpot(receiverOranye.x, Math.min(-5.6, receiverOranye.z), 'oranye');
  const recOranyePt = { x: recOranyeSpot.x, y: 1.05, z: recOranyeSpot.z + 0.38 };
  const setOranyePt = { x: oranyeTactics.setSpot.x, y: 2.34, z: oranyeTactics.setSpot.z };
  const spikeOranyeRawPt = {
    x: oranyeTactics.spikeSpot.x,
    y: netHeight + 0.82,
    z: oranyeTactics.spikeSpot.z + 0.22,
  };

  const recBiruSpot = clampCourtSpot(receiverBiru.x, Math.max(5.6, receiverBiru.z), 'biru');
  const recBiruPt = { x: recBiruSpot.x, y: 1.05, z: recBiruSpot.z - 0.38 };
  const setBiruPt = { x: biruTactics.setSpot.x, y: 2.34, z: biruTactics.setSpot.z };

  const phases: RallyPhase[] = [];

  if (mode === 'servis') {
    const sMeta = SERVE_META_MAP[serveTech];
    const isBawah = serveTech === 'bawah';
    const isFloat = serveTech === 'jump_float';
    const isJumpServe = serveTech === 'jump_serve';

    const hitSpot = isJumpServe
      ? { x: serveSpot.x, z: 8.6 } // lands forward after high leap from behind line
      : isFloat
        ? { x: serveSpot.x, z: 9.05 }
        : serveSpot;

    const holdPt = isBawah
      ? { x: serveSpot.x - 0.16, y: 0.92, z: serveSpot.z - 0.34 }
      : { x: serveSpot.x - 0.14, y: 1.38, z: serveSpot.z - 0.34 };

    const rawContactPt = isBawah
      ? { x: serveSpot.x + 0.1, y: 1.12, z: serveSpot.z - 0.38 }
      : isJumpServe
        ? { x: hitSpot.x + 0.12, y: netHeight + 0.92, z: hitSpot.z - 0.3 }
        : isFloat
          ? { x: hitSpot.x + 0.12, y: netHeight + 0.52, z: hitSpot.z - 0.3 }
          : { x: serveSpot.x + 0.14, y: 2.52, z: serveSpot.z - 0.32 };

    const contactPt = isJumpServe
      ? ensureStraightSmashHeight(rawContactPt, recOranyePt, netHeight, 0.25)
      : rawContactPt;

    const serveColor = isBawah ? 0x34d399 : isJumpServe ? 0xf97316 : isFloat ? 0xa78bfa : 0x38bdf8;

    phases.push({
      label: `1/3 · LEMPARAN ${sMeta.shortLabel.toUpperCase()}`,
      caption: `${getPlayerCaption(serverBiru)} menyiapkan ${sMeta.label} — ${sMeta.cue}`,
      duration: isJumpServe ? 1.05 : isBawah ? 0.72 : 0.85,
      actorId: serverBiru.id,
      actorPose: isBawah ? 'servis_bawah_toss' : isJumpServe ? 'jump_serve_toss' : 'servis_toss',
      actorMoveTo: isJumpServe ? hitSpot : serveSpot,
      receiverId: receiverOranye.id,
      receiverPose: 'ready',
      receiverMoveTo: recOranyeSpot,
      ballStart: holdPt,
      ballEnd: contactPt,
      ballPeakY: isJumpServe ? contactPt.y + 0.55 : isBawah ? contactPt.y + 0.28 : contactPt.y + 0.42,
      arcColor: serveColor,
      showGuide: false,
      isToss: true,
    });
    phases.push({
      label: `2/3 · ${sMeta.label.toUpperCase()}`,
      caption: `${getPlayerCaption(serverBiru)} memukul ${sMeta.label} (${sMeta.tempo}) menuju ${getPlayerCaption(receiverOranye)}`,
      duration: isJumpServe ? 0.78 : isFloat ? 1.08 : isBawah ? 1.65 : 1.18,
      actorId: serverBiru.id,
      actorPose: isBawah ? 'servis_bawah' : isJumpServe ? 'jump_serve' : 'servis',
      actorMoveTo: hitSpot,
      receiverId: receiverOranye.id,
      receiverPose: isJumpServe ? 'dig' : 'passing',
      receiverMoveTo: recOranyeSpot,
      ballStart: contactPt,
      ballEnd: recOranyePt,
      ballPeakY: isJumpServe
        ? contactPt.y
        : isFloat
          ? ensureNetClearance(contactPt, recOranyePt, netHeight + 0.65, netHeight, 0.35)
          : isBawah
            ? ensureNetClearance(contactPt, recOranyePt, netHeight + 2.35, netHeight, 0.85)
            : ensureNetClearance(contactPt, recOranyePt, netHeight + 1.08, netHeight, 0.42),
      arcColor: serveColor,
      showGuide: true,
      isStraightDrive: isJumpServe,
      driveSagY: 0.08,
      floatWobble: isFloat,
    });
    phases.push({
      label: '3/3 · PENERIMAAN & SIAP ULANG',
      caption: `${getPlayerCaption(receiverOranye)} mengontrol bola dengan passing bawah menuju Tosser`,
      duration: 1.32,
      actorId: receiverOranye.id,
      actorPose: 'passing',
      actorMoveTo: recOranyeSpot,
      receiverId: tosserOranye.id,
      receiverPose: 'passing_atas',
      receiverMoveTo: oranyeTactics.setSpot,
      ballStart: recOranyePt,
      ballEnd: setOranyePt,
      ballPeakY: Math.max(setOranyePt.y + 1.35, 3.85),
      arcColor: 0xfacc15,
      showGuide: true,
    });
    phases.push({
      label: 'SIAP SERVIS ULANG',
      caption: `Bola dikembalikan ke ${getPlayerCaption(serverBiru)} untuk repetisi ${sMeta.label}`,
      duration: 1.15,
      actorId: tosserOranye.id,
      actorPose: 'passing_atas',
      actorMoveTo: oranyeTactics.setSpot,
      receiverId: serverBiru.id,
      receiverPose: 'ready',
      receiverMoveTo: serveSpot,
      ballStart: setOranyePt,
      ballEnd: holdPt,
      ballPeakY: ensureNetClearance(setOranyePt, holdPt, netHeight + 1.65, netHeight, 0.6),
      arcColor: 0x94a3b8,
      showGuide: false,
    });
  } else if (mode === 'passing') {
    const pMeta = PASSING_META_MAP[passTech];
    const isAtas = passTech === 'atas';
    const isDig = passTech === 'dig';
    const isFar = passTech === 'bola_jauh';

    const feedStart = isDig
      ? { x: spikerOranye.x, y: netHeight + 0.8, z: -1.4 }
      : { x: tosserOranye.x * 0.5, y: 2.38, z: -6.2 };

    const passSpot = isFar
      ? { x: 2.1, z: 3.35 } // sprint forward near 3m line
      : isAtas
        ? { x: 0.4, z: 4.55 }
        : recBiruSpot;

    const passPt = isAtas
      ? { x: passSpot.x, y: 2.28, z: passSpot.z }
      : { x: passSpot.x, y: isDig ? 0.92 : 1.05, z: passSpot.z - 0.35 };

    const safeFeedStart = isDig
      ? ensureStraightSmashHeight(feedStart, passPt, netHeight, 0.2)
      : feedStart;

    const passTargetPt = isAtas
      ? { x: biruTactics.spikeSpot.x, y: netHeight + 0.72, z: biruTactics.spikeSpot.z }
      : setBiruPt;

    const passTargetSpot = isAtas ? biruTactics.spikeSpot : biruTactics.setSpot;
    const pColor = isAtas ? 0x34d399 : isDig ? 0xf97316 : isFar ? 0xa78bfa : 0xfacc15;

    phases.push({
      label: `1/3 · BOLA DATANG (${pMeta.shortLabel.toUpperCase()})`,
      caption: isDig
        ? `${getPlayerCaption(spikerOranye)} melakukan smash keras lurus ke arah ${getPlayerCaption(receiverBiru)}`
        : `Bola dikirim menuju area ${getPlayerCaption(receiverBiru)} untuk latihan ${pMeta.label}`,
      duration: isDig ? 0.72 : 1.38,
      actorId: isDig ? spikerOranye.id : tosserOranye.id,
      actorPose: isDig ? 'smash' : 'passing_atas',
      actorMoveTo: isDig ? { x: spikerOranye.x, z: -1.4 } : { x: feedStart.x, z: feedStart.z - 0.35 },
      receiverId: receiverBiru.id,
      receiverPose: isAtas ? 'passing_atas' : isDig ? 'dig' : 'passing',
      receiverMoveTo: passSpot,
      ballStart: safeFeedStart,
      ballEnd: passPt,
      ballPeakY: isDig
        ? safeFeedStart.y
        : ensureNetClearance(safeFeedStart, passPt, netHeight + 1.8, netHeight, 0.65),
      arcColor: isDig ? 0xf97316 : 0x38bdf8,
      showGuide: true,
      isStraightDrive: isDig,
      driveSagY: 0.06,
    });
    phases.push({
      label: `2/3 · ${pMeta.label.toUpperCase()}`,
      caption: `${getPlayerCaption(receiverBiru)} — ${pMeta.cue}`,
      duration: isAtas ? 1.25 : 1.38,
      actorId: receiverBiru.id,
      actorPose: isAtas ? 'passing_atas' : isDig ? 'dig' : 'passing',
      actorMoveTo: passSpot,
      receiverId: isAtas ? spikerBiru.id : tosserBiru.id,
      receiverPose: isAtas ? 'approach_jump' : 'passing_atas',
      receiverMoveTo: passTargetSpot,
      ballStart: passPt,
      ballEnd: passTargetPt,
      ballPeakY: Math.max(passTargetPt.y + (isFar ? 2.1 : 1.55), 4.05),
      arcColor: pColor,
      showGuide: true,
    });
    phases.push({
      label: '3/3 · UMPAN BALIK',
      caption: `Bola dikirim balik ke sisi lawan untuk repetisi ${pMeta.label}`,
      duration: 1.4,
      actorId: isAtas ? spikerBiru.id : tosserBiru.id,
      actorPose: isAtas ? 'passing_atas' : 'tosser',
      actorMoveTo: passTargetSpot,
      receiverId: isDig ? spikerOranye.id : tosserOranye.id,
      receiverPose: 'ready',
      receiverMoveTo: isDig ? { x: spikerOranye.x, z: -1.4 } : { x: feedStart.x, z: feedStart.z - 0.35 },
      ballStart: passTargetPt,
      ballEnd: safeFeedStart,
      ballPeakY: ensureNetClearance(passTargetPt, safeFeedStart, netHeight + 1.85, netHeight, 0.58),
      arcColor: 0x34d399,
      showGuide: true,
    });
  } else if (mode === 'smash') {
    const spikeMeta = SPIKE_META_MAP[spikeTech] ?? SPIKE_META_MAP.open;
    const isBackRow = spikeTech === 'back_attack';
    const isQuick = spikeTech === 'quick';
    const isSemi = spikeTech === 'semi';
    const isSlide = spikeTech === 'slide';
    const isCross = spikeTech === 'cross_court';
    const isRoll = spikeTech === 'roll_shot';
    const isTip = spikeTech === 'tip';
    const isHardStraight = !isTip && !isRoll;

    const attackerBiru = isQuick || isSlide
      ? pickPlayer(players, 'biru', ['MB', 'OH', 'OP'], (l) => l[0], [tosserBiru.id]) ?? spikerBiru
      : isBackRow
        ? pickPlayer(players, 'biru', ['OH', 'OP', 'AR'], (l) => [...l].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0], [tosserBiru.id, receiverBiru.id]) ?? spikerBiru
        : spikerBiru;

    const setSpotLocal = isQuick
      ? { x: 0.9, z: 1.5 }
      : isSlide
        ? { x: 0.3, z: 1.55 }
        : isBackRow
          ? { x: 1.25, z: 1.6 }
          : biruTactics.setSpot;

    const hitSpotLocal = isQuick
      ? { x: 0.0, z: 1.15 }
      : isSemi
        ? { x: -1.85, z: 1.28 }
        : isSlide
          ? { x: 3.15, z: 1.32 }
          : isBackRow
            ? { x: 0.0, z: 3.35 }
            : isCross
              ? { x: -3.45, z: 1.35 }
              : { x: -3.25, z: 1.38 };

    const digSpot = isTip
      ? { x: hitSpotLocal.x * 0.65 + 0.8, z: -2.4 }
      : isRoll
        ? { x: 0.9, z: -5.4 }
        : isQuick
          ? { x: 0.35, z: -4.15 }
          : isSlide
            ? { x: -2.6, z: -5.1 }
            : isCross
              ? { x: 3.35, z: -4.1 } // steep diagonal cross-court corner!
              : isBackRow
                ? { x: -0.9, z: -6.2 }
                : { x: 1.85, z: -5.75 };

    const digPt = { x: digSpot.x, y: isTip ? 0.9 : 0.96, z: digSpot.z };

    const setPtLocal = { x: setSpotLocal.x, y: 2.34, z: setSpotLocal.z };
    const rawHitPt = {
      x: hitSpotLocal.x,
      y: isQuick ? netHeight + 0.68 : isTip ? netHeight + 0.65 : isBackRow ? netHeight + 1.05 : netHeight + 0.84,
      z: hitSpotLocal.z - (isBackRow ? 0.15 : 0.2),
    };
    const hitPtLocal = isHardStraight
      ? ensureStraightSmashHeight(rawHitPt, digPt, netHeight, isQuick ? 0.18 : 0.2)
      : rawHitPt;

    const setDuration = isQuick ? 0.76 : isSlide ? 1.02 : isSemi ? 1.06 : isBackRow ? 1.24 : 1.44;
    const setPeakY = isQuick
      ? Math.max(hitPtLocal.y + 0.24, netHeight + 0.88)
      : isSlide
        ? Math.max(hitPtLocal.y + 0.52, netHeight + 1.22)
        : isSemi
          ? Math.max(hitPtLocal.y + 0.68, netHeight + 1.4)
          : isBackRow
            ? Math.max(hitPtLocal.y + 1.15, netHeight + 2.05)
            : Math.max(hitPtLocal.y + 1.32, netHeight + 2.28);

    const blkSpotLocal = {
      x: isQuick ? 0.15 : isSlide ? 2.85 : isBackRow ? 0.0 : isCross ? -2.95 : hitSpotLocal.x,
      z: -0.9,
    };

    const smashDuration = isTip ? 0.98 : isRoll ? 0.88 : isQuick ? 0.42 : isCross ? 0.5 : isBackRow ? 0.62 : 0.52;
    const smashPeakY = isTip
      ? Math.max(hitPtLocal.y + 0.82, netHeight + 1.45)
      : isRoll
        ? ensureNetClearance(hitPtLocal, digPt, netHeight + 1.42, netHeight, 0.58)
        : hitPtLocal.y;

    const setColor = isQuick ? 0xfacc15 : isSlide ? 0xa78bfa : isBackRow ? 0x38bdf8 : isTip ? 0x2dd4bf : isRoll ? 0x60a5fa : 0x34d399;
    const hitColor = isTip ? 0x2dd4bf : isRoll ? 0x38bdf8 : isQuick ? 0xef4444 : 0xf97316;

    phases.push({
      label: `1/3 · UMPAN ${spikeMeta.shortLabel.toUpperCase()}`,
      caption: `${getPlayerCaption(tosserBiru)} memberi umpan ${spikeMeta.label} (${spikeMeta.tempo}) ke ${getPlayerCaption(attackerBiru)}`,
      duration: setDuration,
      actorId: tosserBiru.id,
      actorPose: 'tosser',
      actorMoveTo: setSpotLocal,
      receiverId: attackerBiru.id,
      receiverPose: 'approach_jump',
      receiverMoveTo: hitSpotLocal,
      blockerId: blockerOranye.id,
      blockerPose: isQuick ? 'block_prep' : 'ready',
      blockerMoveTo: isQuick ? { x: blkSpotLocal.x + 0.55, z: -0.95 } : blkSpotLocal,
      ballStart: setPtLocal,
      ballEnd: hitPtLocal,
      ballPeakY: setPeakY,
      arcColor: setColor,
      showGuide: true,
    });
    phases.push({
      label: `2/3 · ${spikeMeta.label.toUpperCase()}`,
      caption: isTip
        ? `${getPlayerCaption(attackerBiru)} menipu blocker dengan sentuhan lembut ke ruang kosong belakang net`
        : isRoll
          ? `${getPlayerCaption(attackerBiru)} memelintir bola topspin melambung rapi melewati atas block`
          : `${getPlayerCaption(attackerBiru)} menyambar lurus tajam (${spikeMeta.label}) melewati ${getPlayerCaption(blockerOranye)}!`,
      duration: smashDuration,
      actorId: attackerBiru.id,
      actorPose: isTip ? 'tip_touch' : 'smash',
      actorMoveTo: hitSpotLocal,
      receiverId: receiverOranye.id,
      receiverPose: 'dig',
      receiverMoveTo: digSpot,
      blockerId: blockerOranye.id,
      blockerPose: 'block',
      blockerMoveTo: blkSpotLocal,
      ballStart: hitPtLocal,
      ballEnd: digPt,
      ballPeakY: smashPeakY,
      arcColor: hitColor,
      showGuide: true,
      isStraightDrive: isHardStraight,
      driveSagY: isRoll ? 0 : 0.05,
      isPointEnd: 'biru',
    });
    phases.push({
      label: '3/3 · TRANSISI & ULANG',
      caption: `${getPlayerCaption(receiverOranye)} mengangkat bola kembali ke ${getPlayerCaption(tosserBiru)}`,
      duration: 1.35,
      actorId: receiverOranye.id,
      actorPose: 'passing',
      actorMoveTo: digSpot,
      receiverId: tosserBiru.id,
      receiverPose: 'passing_atas',
      receiverMoveTo: setSpotLocal,
      ballStart: digPt,
      ballEnd: setPtLocal,
      ballPeakY: ensureNetClearance(digPt, setPtLocal, netHeight + 1.9, netHeight, 0.55),
      arcColor: 0xfacc15,
      showGuide: true,
    });
  } else if (mode === 'tipuan') {
    const fMeta = FEINT_META_MAP[feintTech];
    const mbBiru = pickPlayer(players, 'biru', ['MB', 'OH'], (l) => l[0], [tosserBiru.id]) ?? blockerBiru;
    const decoyRight = rightAttackerBiru ?? spikerBiru;

    if (feintTech === 'setter_dump') {
      const dumpSpot = { x: 1.45, z: 1.05 };
      const dumpPt = { x: 1.45, y: netHeight + 0.5, z: 0.72 };
      const landSpot = { x: -1.8, z: -2.25 };
      const landPt = { x: landSpot.x, y: 0.85, z: landSpot.z };

      phases.push({
        label: '1/3 · PASSING KE TOSSER',
        caption: `${getPlayerCaption(receiverBiru)} mengalirkan bola sempurna ke ${getPlayerCaption(tosserBiru)}`,
        duration: 1.15,
        actorId: receiverBiru.id,
        actorPose: 'passing',
        actorMoveTo: recBiruSpot,
        receiverId: tosserBiru.id,
        receiverPose: 'tosser',
        receiverMoveTo: dumpSpot,
        decoyId: spikerBiru.id,
        decoyPose: 'approach_jump',
        decoyMoveTo: { x: -3.0, z: 1.5 },
        blockerId: blockerOranye.id,
        blockerPose: 'block_prep',
        blockerMoveTo: { x: -2.85, z: -0.95 }, // pulled left by decoy!
        ballStart: recBiruPt,
        ballEnd: dumpPt,
        ballPeakY: Math.max(dumpPt.y + 1.1, 3.85),
        arcColor: 0xfacc15,
        showGuide: true,
      });
      phases.push({
        label: '2/3 · SETTER DUMP!',
        caption: `${getPlayerCaption(tosserBiru)} menipu seluruh blok lawan dengan mendorong bola langsung ke area kosong!`,
        duration: 0.92,
        actorId: tosserBiru.id,
        actorPose: 'setter_dump',
        actorMoveTo: dumpSpot,
        receiverId: receiverOranye.id,
        receiverPose: 'dig',
        receiverMoveTo: landSpot,
        blockerId: blockerOranye.id,
        blockerPose: 'block',
        blockerMoveTo: { x: -2.85, z: -0.95 },
        ballStart: dumpPt,
        ballEnd: landPt,
        ballPeakY: Math.max(dumpPt.y + 0.58, netHeight + 0.85),
        arcColor: 0x2dd4bf,
        showGuide: true,
        isPointEnd: 'biru',
      });
      phases.push({
        label: '3/3 · SIAP ULANG',
        caption: `${fMeta.cue}`,
        duration: 1.25,
        actorId: receiverOranye.id,
        actorPose: 'passing',
        actorMoveTo: landSpot,
        receiverId: receiverBiru.id,
        receiverPose: 'ready',
        receiverMoveTo: recBiruSpot,
        ballStart: landPt,
        ballEnd: recBiruPt,
        ballPeakY: ensureNetClearance(landPt, recBiruPt, netHeight + 1.85, netHeight, 0.55),
        arcColor: 0x94a3b8,
        showGuide: false,
      });
    } else if (feintTech === 'fake_quick') {
      const setSpotLocal = { x: 0.65, z: 1.5 };
      const setPtLocal = { x: setSpotLocal.x, y: 2.34, z: setSpotLocal.z };
      const openSpot = { x: -3.25, z: 1.38 };
      const digSpot = { x: 1.75, z: -5.5 };
      const digPt = { x: digSpot.x, y: 0.96, z: digSpot.z };
      const hitPt = ensureStraightSmashHeight({ x: openSpot.x, y: netHeight + 0.88, z: openSpot.z - 0.18 }, digPt, netHeight, 0.2);

      phases.push({
        label: '1/3 · PANCINGAN FAKE QUICK!',
        caption: `${getPlayerCaption(mbBiru)} melompat pura-pura Quick — blocker lawan terpancing ke tengah!`,
        duration: 1.15,
        actorId: tosserBiru.id,
        actorPose: 'tosser',
        actorMoveTo: setSpotLocal,
        receiverId: spikerBiru.id,
        receiverPose: 'approach_jump',
        receiverMoveTo: openSpot,
        decoyId: mbBiru.id,
        decoyPose: 'fake_jump',
        decoyMoveTo: { x: -0.1, z: 1.15 },
        blockerId: blockerOranye.id,
        blockerPose: 'block',
        blockerMoveTo: { x: 0.05, z: -0.9 }, // completely fooled in the middle!
        ballStart: setPtLocal,
        ballEnd: hitPt,
        ballPeakY: Math.max(hitPt.y + 1.15, netHeight + 2.05),
        arcColor: 0xa78bfa,
        showGuide: true,
      });
      phases.push({
        label: '2/3 · OPEN SMASH BEBAS BLOK!',
        caption: `${getPlayerCaption(spikerBiru)} memukul lurus tajam tanpa hadangan block!`,
        duration: 0.5,
        actorId: spikerBiru.id,
        actorPose: 'smash',
        actorMoveTo: openSpot,
        receiverId: receiverOranye.id,
        receiverPose: 'dig',
        receiverMoveTo: digSpot,
        blockerId: blockerOranye.id,
        blockerPose: 'ready',
        blockerMoveTo: { x: -0.55, z: -1.1 }, // too late to reach outside!
        ballStart: hitPt,
        ballEnd: digPt,
        ballPeakY: hitPt.y,
        arcColor: 0xf97316,
        showGuide: true,
        isStraightDrive: true,
        driveSagY: 0.05,
        isPointEnd: 'biru',
      });
      phases.push({
        label: '3/3 · SIAP ULANG',
        caption: `Bola dikembalikan ke ${getPlayerCaption(tosserBiru)} untuk mengulang kombinasi tipuan`,
        duration: 1.3,
        actorId: receiverOranye.id,
        actorPose: 'passing',
        actorMoveTo: digSpot,
        receiverId: tosserBiru.id,
        receiverPose: 'passing_atas',
        receiverMoveTo: setSpotLocal,
        ballStart: digPt,
        ballEnd: setPtLocal,
        ballPeakY: ensureNetClearance(digPt, setPtLocal, netHeight + 1.85, netHeight, 0.55),
        arcColor: 0xfacc15,
        showGuide: true,
      });
    } else if (feintTech === 'fake_front_pipe') {
      const setSpotLocal = { x: 1.25, z: 1.55 };
      const setPtLocal = { x: setSpotLocal.x, y: 2.34, z: setSpotLocal.z };
      const pipeSpot = { x: 0.0, z: 3.35 };
      const digSpot = { x: -0.9, z: -6.1 };
      const digPt = { x: digSpot.x, y: 0.96, z: digSpot.z };
      const hitPt = ensureStraightSmashHeight({ x: pipeSpot.x, y: netHeight + 1.08, z: pipeSpot.z - 0.16 }, digPt, netHeight, 0.22);

      phases.push({
        label: '1/3 · FAKE DEPAN → PIPE!',
        caption: `${getPlayerCaption(spikerBiru)} melompat tipuan di kiri depan; bola justru diarahkan ke baris belakang!`,
        duration: 1.22,
        actorId: tosserBiru.id,
        actorPose: 'tosser',
        actorMoveTo: setSpotLocal,
        receiverId: receiverBiru.id,
        receiverPose: 'approach_jump',
        receiverMoveTo: pipeSpot,
        decoyId: spikerBiru.id,
        decoyPose: 'fake_jump',
        decoyMoveTo: { x: -3.1, z: 1.35 },
        blockerId: blockerOranye.id,
        blockerPose: 'block',
        blockerMoveTo: { x: -2.9, z: -0.9 }, // fooled out left!
        ballStart: setPtLocal,
        ballEnd: hitPt,
        ballPeakY: Math.max(hitPt.y + 1.15, netHeight + 2.05),
        arcColor: 0x38bdf8,
        showGuide: true,
      });
      phases.push({
        label: '2/3 · SMASH PIPE (3 METER)!',
        caption: `${getPlayerCaption(receiverBiru)} terbang dari belakang garis 3 m menyambar lurus jalur tengah yang terbuka!`,
        duration: 0.6,
        actorId: receiverBiru.id,
        actorPose: 'smash',
        actorMoveTo: pipeSpot,
        receiverId: receiverOranye.id,
        receiverPose: 'dig',
        receiverMoveTo: digSpot,
        blockerId: blockerOranye.id,
        blockerPose: 'ready',
        blockerMoveTo: { x: -1.6, z: -1.1 },
        ballStart: hitPt,
        ballEnd: digPt,
        ballPeakY: hitPt.y,
        arcColor: 0xf97316,
        showGuide: true,
        isStraightDrive: true,
        driveSagY: 0.06,
        isPointEnd: 'biru',
      });
      phases.push({
        label: '3/3 · SIAP ULANG',
        caption: `${fMeta.cue}`,
        duration: 1.3,
        actorId: receiverOranye.id,
        actorPose: 'passing',
        actorMoveTo: digSpot,
        receiverId: tosserBiru.id,
        receiverPose: 'passing_atas',
        receiverMoveTo: setSpotLocal,
        ballStart: digPt,
        ballEnd: setPtLocal,
        ballPeakY: ensureNetClearance(digPt, setPtLocal, netHeight + 1.85, netHeight, 0.55),
        arcColor: 0xfacc15,
        showGuide: true,
      });
    } else if (feintTech === 'fake_slide') {
      const setSpotLocal = { x: 0.9, z: 1.5 };
      const setPtLocal = { x: setSpotLocal.x, y: 2.34, z: setSpotLocal.z };
      const quickSpot = { x: 0.0, z: 1.15 };
      const digSpot = { x: 0.3, z: -4.2 };
      const digPt = { x: digSpot.x, y: 0.96, z: digSpot.z };
      const hitPt = ensureStraightSmashHeight({ x: quickSpot.x, y: netHeight + 0.7, z: quickSpot.z - 0.15 }, digPt, netHeight, 0.2);

      phases.push({
        label: '1/3 · FAKE SLIDE KANAN!',
        caption: `${getPlayerCaption(decoyRight)} berlari menyamping pura-pura Slide menarik blocker ke kanan!`,
        duration: 0.85,
        actorId: tosserBiru.id,
        actorPose: 'tosser',
        actorMoveTo: setSpotLocal,
        receiverId: mbBiru.id,
        receiverPose: 'approach_jump',
        receiverMoveTo: quickSpot,
        decoyId: decoyRight.id,
        decoyPose: 'fake_jump',
        decoyMoveTo: { x: 3.1, z: 1.32 },
        blockerId: blockerOranye.id,
        blockerPose: 'block',
        blockerMoveTo: { x: 2.75, z: -0.9 }, // fooled right!
        ballStart: setPtLocal,
        ballEnd: hitPt,
        ballPeakY: Math.max(hitPt.y + 0.24, netHeight + 0.9),
        arcColor: 0xfacc15,
        showGuide: true,
      });
      phases.push({
        label: '2/3 · QUICK TENGAH TAJAM!',
        caption: `${getPlayerCaption(mbBiru)} menyambar cepat lurus di tengah net yang kosong!`,
        duration: 0.42,
        actorId: mbBiru.id,
        actorPose: 'smash',
        actorMoveTo: quickSpot,
        receiverId: receiverOranye.id,
        receiverPose: 'dig',
        receiverMoveTo: digSpot,
        blockerId: blockerOranye.id,
        blockerPose: 'ready',
        blockerMoveTo: { x: 1.5, z: -1.1 },
        ballStart: hitPt,
        ballEnd: digPt,
        ballPeakY: hitPt.y,
        arcColor: 0xef4444,
        showGuide: true,
        isStraightDrive: true,
        driveSagY: 0.04,
        isPointEnd: 'biru',
      });
      phases.push({
        label: '3/3 · SIAP ULANG',
        caption: `${fMeta.cue}`,
        duration: 1.3,
        actorId: receiverOranye.id,
        actorPose: 'passing',
        actorMoveTo: digSpot,
        receiverId: tosserBiru.id,
        receiverPose: 'passing_atas',
        receiverMoveTo: setSpotLocal,
        ballStart: digPt,
        ballEnd: setPtLocal,
        ballPeakY: ensureNetClearance(digPt, setPtLocal, netHeight + 1.85, netHeight, 0.55),
        arcColor: 0xfacc15,
        showGuide: true,
      });
    } else {
      // Tip / Dink (spiker fake smash -> soft fingertip drop behind blocker)
      const tipSpot = { x: -3.15, z: 1.38 };
      const tipPt = { x: tipSpot.x, y: netHeight + 0.65, z: tipSpot.z - 0.15 };
      const dropSpot = { x: -1.6, z: -2.35 };
      const dropPt = { x: dropSpot.x, y: 0.85, z: dropSpot.z };

      phases.push({
        label: '1/3 · UMPAN & ANCAMAN SMASH',
        caption: `${getPlayerCaption(spikerBiru)} berlari penuh & melompat seolah akan melakukan smash keras`,
        duration: 1.35,
        actorId: tosserBiru.id,
        actorPose: 'tosser',
        actorMoveTo: biruTactics.setSpot,
        receiverId: spikerBiru.id,
        receiverPose: 'approach_jump',
        receiverMoveTo: tipSpot,
        blockerId: blockerOranye.id,
        blockerPose: 'block_prep',
        blockerMoveTo: { x: -3.0, z: -0.9 },
        ballStart: setBiruPt,
        ballEnd: tipPt,
        ballPeakY: Math.max(tipPt.y + 1.28, netHeight + 2.15),
        arcColor: 0x34d399,
        showGuide: true,
      });
      phases.push({
        label: '2/3 · TIP / DINK!',
        caption: `${getPlayerCaption(spikerBiru)} menyentuh bola lembut melewati atas tangan ${getPlayerCaption(blockerOranye)} ke area kosong!`,
        duration: 1.0,
        actorId: spikerBiru.id,
        actorPose: 'tip_touch',
        actorMoveTo: tipSpot,
        receiverId: receiverOranye.id,
        receiverPose: 'dig',
        receiverMoveTo: dropSpot,
        blockerId: blockerOranye.id,
        blockerPose: 'block',
        blockerMoveTo: { x: -3.0, z: -0.9 },
        ballStart: tipPt,
        ballEnd: dropPt,
        ballPeakY: Math.max(tipPt.y + 0.8, netHeight + 1.48),
        arcColor: 0x2dd4bf,
        showGuide: true,
        isPointEnd: 'biru',
      });
      phases.push({
        label: '3/3 · SIAP ULANG',
        caption: `${fMeta.cue}`,
        duration: 1.3,
        actorId: receiverOranye.id,
        actorPose: 'passing',
        actorMoveTo: dropSpot,
        receiverId: tosserBiru.id,
        receiverPose: 'passing_atas',
        receiverMoveTo: biruTactics.setSpot,
        ballStart: dropPt,
        ballEnd: setBiruPt,
        ballPeakY: ensureNetClearance(dropPt, setBiruPt, netHeight + 1.85, netHeight, 0.55),
        arcColor: 0xfacc15,
        showGuide: true,
      });
    }
  } else if (mode === 'block') {
    const reboundSpot = { x: oranyeTactics.spikeSpot.x * 0.5, z: -4.2 };
    const reboundPt = { x: reboundSpot.x, y: 1.0, z: reboundSpot.z };
    const blockContactPt = { x: oranyeTactics.spikeSpot.x, y: netHeight + 0.36, z: 0.4 };
    const spikeOranyePt = ensureStraightSmashHeight(spikeOranyeRawPt, blockContactPt, netHeight, 0.14);

    phases.push({
      label: '1/3 · UMPAN SERANGAN',
      caption: `${getPlayerCaption(tosserOranye)} mengumpan ke ${getPlayerCaption(spikerOranye)}, ${getPlayerCaption(blockerBiru)} bersiap di net`,
      duration: 1.35,
      actorId: tosserOranye.id,
      actorPose: 'tosser',
      actorMoveTo: oranyeTactics.setSpot,
      receiverId: spikerOranye.id,
      receiverPose: 'approach_jump',
      receiverMoveTo: oranyeTactics.spikeSpot,
      blockerId: blockerBiru.id,
      blockerPose: 'block_prep',
      blockerMoveTo: blockBiruSpot,
      ballStart: setOranyePt,
      ballEnd: spikeOranyePt,
      ballPeakY: Math.max(spikeOranyePt.y + 1.15, netHeight + 1.95),
      arcColor: 0x34d399,
      showGuide: true,
    });
    phases.push({
      label: '2/3 · SMASH KE BLOCK',
      caption: `${getPlayerCaption(spikerOranye)} melakukan smash lurus keras dihadang tangan ${getPlayerCaption(blockerBiru)}`,
      duration: 0.34,
      actorId: spikerOranye.id,
      actorPose: 'smash',
      actorMoveTo: oranyeTactics.spikeSpot,
      receiverId: blockerBiru.id,
      receiverPose: 'block',
      receiverMoveTo: blockBiruSpot,
      ballStart: spikeOranyePt,
      ballEnd: blockContactPt,
      ballPeakY: spikeOranyePt.y,
      arcColor: 0xef4444,
      showGuide: true,
      isStraightDrive: true,
      driveSagY: 0.02,
    });
    phases.push({
      label: '3/3 · PANTULAN BLOCK',
      caption: `Bola terpantul rapi kembali ke sisi lawan dan diamankan ${getPlayerCaption(receiverOranye)}`,
      duration: 0.96,
      actorId: blockerBiru.id,
      actorPose: 'block',
      actorMoveTo: blockBiruSpot,
      receiverId: receiverOranye.id,
      receiverPose: 'dig',
      receiverMoveTo: reboundSpot,
      ballStart: blockContactPt,
      ballEnd: reboundPt,
      ballPeakY: blockContactPt.y,
      arcColor: 0xef4444,
      showGuide: true,
      isStraightDrive: true,
      driveSagY: 0.14,
      isPointEnd: 'biru',
    });
    phases.push({
      label: 'SIAP ULANG',
      caption: `Bola dialirkan ke ${getPlayerCaption(tosserOranye)} untuk pengulangan latihan block`,
      duration: 1.2,
      actorId: receiverOranye.id,
      actorPose: 'passing',
      actorMoveTo: reboundSpot,
      receiverId: tosserOranye.id,
      receiverPose: 'passing_atas',
      receiverMoveTo: oranyeTactics.setSpot,
      ballStart: reboundPt,
      ballEnd: setOranyePt,
      ballPeakY: Math.max(setOranyePt.y + 1.15, 3.6),
      arcColor: 0xfacc15,
      showGuide: true,
    });
  } else {
    // FULL TACTICAL RALLY — straight fierce downward smashes + smooth passes & sets!
    const floorHitPt = {
      x: THREE.MathUtils.clamp(-oranyeTactics.spikeSpot.x * 0.45, -2.8, 2.8),
      y: BALL_RADIUS,
      z: -6.2,
    };
    const spikeOranyePt = ensureStraightSmashHeight(spikeOranyeRawPt, recBiruPt, netHeight, 0.18);
    const spikeBiruRawPt = {
      x: biruTactics.spikeSpot.x,
      y: netHeight + 0.85,
      z: biruTactics.spikeSpot.z - 0.2,
    };
    const spikeBiruPt = ensureStraightSmashHeight(spikeBiruRawPt, floorHitPt, netHeight, 0.18);

    phases.push({
      label: '1/7 · LEMPARAN SERVIS',
      caption: `${getPlayerCaption(serverBiru)} melambungkan bola tinggi di garis belakang`,
      duration: 0.85,
      actorId: serverBiru.id,
      actorPose: 'servis_toss',
      actorMoveTo: serveSpot,
      receiverId: receiverOranye.id,
      receiverPose: 'ready',
      receiverMoveTo: recOranyeSpot,
      ballStart: serveHoldPt,
      ballEnd: serveHitPt,
      ballPeakY: serveHitPt.y + 0.42,
      arcColor: 0x38bdf8,
      showGuide: false,
      isToss: true,
    });
    phases.push({
      label: '2/7 · SERVIS ATAS',
      caption: `${getPlayerCaption(serverBiru)} servis terarah melewati net menuju ${getPlayerCaption(receiverOranye)}`,
      duration: 1.25,
      actorId: serverBiru.id,
      actorPose: 'servis',
      actorMoveTo: serveSpot,
      receiverId: receiverOranye.id,
      receiverPose: 'passing',
      receiverMoveTo: recOranyeSpot,
      ballStart: serveHitPt,
      ballEnd: recOranyePt,
      ballPeakY: ensureNetClearance(serveHitPt, recOranyePt, netHeight + 1.1, netHeight, 0.42),
      arcColor: 0x38bdf8,
      showGuide: true,
    });
    phases.push({
      label: '3/7 · PASSING BAWAH',
      caption: `${getPlayerCaption(receiverOranye)} menerima bola & mengarahkannya ke ${getPlayerCaption(tosserOranye)}`,
      duration: 1.3,
      actorId: receiverOranye.id,
      actorPose: 'passing',
      actorMoveTo: recOranyeSpot,
      receiverId: tosserOranye.id,
      receiverPose: 'passing_atas',
      receiverMoveTo: oranyeTactics.setSpot,
      ballStart: recOranyePt,
      ballEnd: setOranyePt,
      ballPeakY: Math.max(setOranyePt.y + 1.55, 4.0),
      arcColor: 0xfacc15,
      showGuide: true,
    });
    phases.push({
      label: '4/7 · UMPAN TOSSER',
      caption: `${getPlayerCaption(tosserOranye)} memberi umpan tinggi, ${getPlayerCaption(spikerOranye)} melompat menyerang`,
      duration: 1.35,
      actorId: tosserOranye.id,
      actorPose: 'tosser',
      actorMoveTo: oranyeTactics.setSpot,
      receiverId: spikerOranye.id,
      receiverPose: 'approach_jump',
      receiverMoveTo: oranyeTactics.spikeSpot,
      blockerId: blockerBiru.id,
      blockerPose: 'block_prep',
      blockerMoveTo: blockBiruSpot,
      ballStart: setOranyePt,
      ballEnd: spikeOranyePt,
      ballPeakY: Math.max(spikeOranyePt.y + 1.1, netHeight + 1.95),
      arcColor: 0x34d399,
      showGuide: true,
    });
    phases.push({
      label: '5/7 · SMASH & BLOCK',
      caption: `${getPlayerCaption(spikerOranye)} smash lurus tajam melewati ${getPlayerCaption(blockerBiru)}!`,
      duration: 0.56,
      actorId: spikerOranye.id,
      actorPose: 'smash',
      actorMoveTo: oranyeTactics.spikeSpot,
      receiverId: receiverBiru.id,
      receiverPose: 'dig',
      receiverMoveTo: recBiruSpot,
      blockerId: blockerBiru.id,
      blockerPose: 'block',
      blockerMoveTo: blockBiruSpot,
      ballStart: spikeOranyePt,
      ballEnd: recBiruPt,
      ballPeakY: spikeOranyePt.y,
      arcColor: 0xf97316,
      showGuide: true,
      isStraightDrive: true,
      driveSagY: 0.05,
    });
    phases.push({
      label: '6/7 · DIG & UMPAN BALIK',
      caption: `${getPlayerCaption(receiverBiru)} menahan serangan & mengalirkan bola ke ${getPlayerCaption(tosserBiru)}`,
      duration: 1.32,
      actorId: receiverBiru.id,
      actorPose: 'dig',
      actorMoveTo: recBiruSpot,
      receiverId: tosserBiru.id,
      receiverPose: 'passing_atas',
      receiverMoveTo: biruTactics.setSpot,
      ballStart: recBiruPt,
      ballEnd: setBiruPt,
      ballPeakY: Math.max(setBiruPt.y + 1.55, 4.0),
      arcColor: 0xfacc15,
      showGuide: true,
    });
    phases.push({
      label: '7/7 · UMPAN & SERANGAN BALIK',
      caption: `${getPlayerCaption(tosserBiru)} mengumpan matang untuk ${getPlayerCaption(spikerBiru)}`,
      duration: 1.3,
      actorId: tosserBiru.id,
      actorPose: 'tosser',
      actorMoveTo: biruTactics.setSpot,
      receiverId: spikerBiru.id,
      receiverPose: 'approach_jump',
      receiverMoveTo: biruTactics.spikeSpot,
      blockerId: blockerOranye.id,
      blockerPose: 'block_prep',
      blockerMoveTo: blockOranyeSpot,
      ballStart: setBiruPt,
      ballEnd: spikeBiruPt,
      ballPeakY: Math.max(spikeBiruPt.y + 1.05, netHeight + 1.85),
      arcColor: 0x34d399,
      showGuide: true,
    });
    phases.push({
      label: 'POIN! TIM BIRU',
      caption: `${getPlayerCaption(spikerBiru)} menuntaskan reli dengan smash lurus mematikan!`,
      duration: 0.5,
      actorId: spikerBiru.id,
      actorPose: 'smash',
      actorMoveTo: biruTactics.spikeSpot,
      blockerId: blockerOranye.id,
      blockerPose: 'block',
      blockerMoveTo: blockOranyeSpot,
      ballStart: spikeBiruPt,
      ballEnd: floorHitPt,
      ballPeakY: spikeBiruPt.y,
      arcColor: 0xef4444,
      showGuide: true,
      isStraightDrive: true,
      driveSagY: 0.04,
    });
    phases.push({
      label: 'POIN! TIM BIRU +1',
      caption: `Bola menukik jatuh di dalam lapangan — bersiap untuk servis berikutnya`,
      duration: 1.02,
      actorId: spikerBiru.id,
      actorPose: 'ready',
      actorMoveTo: { x: biruTactics.spikeSpot.x, z: 2.35 },
      receiverId: serverBiru.id,
      receiverPose: 'ready',
      receiverMoveTo: serveSpot,
      ballStart: floorHitPt,
      ballEnd: { x: floorHitPt.x * 0.92, y: BALL_RADIUS, z: floorHitPt.z - 1.2 },
      ballPeakY: 1.25,
      arcColor: 0x38bdf8,
      showGuide: false,
      bounceFloor: true,
      isPointEnd: 'biru',
    });
  }

  const totalDuration = phases.reduce((sum, ph) => sum + ph.duration, 0);
  return { phases, totalDuration };
}

/**
 * Samples the volleyball path:
 * - Straight aggressive laser drive when phase.isStraightDrive = true (NO balloon parabola!)
 * - Subtle lateral knuckle wobble when phase.floatWobble = true (Jump Float Serve)
 * - Smooth parabolic arc for passes, sets, underhand serves, roll shots & soft tips.
 */
export function sampleBallArc(
  phase: RallyPhase,
  localT: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const t = THREE.MathUtils.clamp(localT, 0, 1);
  const { ballStart, ballEnd, ballPeakY, bounceFloor, isStraightDrive, driveSagY, floatWobble } = phase;
  let x = ballStart.x + (ballEnd.x - ballStart.x) * t;
  const z = ballStart.z + (ballEnd.z - ballStart.z) * t;

  if (floatWobble) {
    // Signature float-serve lateral knuckle sway mid-flight
    x += Math.sin(t * Math.PI * 3) * 0.22 * Math.sin(t * Math.PI);
  }

  if (bounceFloor) {
    const y =
      t < 0.62
        ? BALL_RADIUS + Math.sin((t / 0.62) * Math.PI) * 1.05
        : BALL_RADIUS + Math.sin(((t - 0.62) / 0.38) * Math.PI) * 0.36;
    return out.set(x, y, z);
  }

  const linY = ballStart.y + (ballEnd.y - ballStart.y) * t;

  if (isStraightDrive) {
    // Fast straight downward attack line with only minuscule physical sag (ZERO balloon arch!)
    const sag = (driveSagY ?? 0.05) * 4 * t * (1 - t);
    return out.set(x, Math.max(BALL_RADIUS, linY - sag), z);
  }

  const basePeak = Math.max(ballPeakY, Math.max(ballStart.y, ballEnd.y) + 0.16);
  const midLin = (ballStart.y + ballEnd.y) * 0.5;
  const boost = (basePeak - midLin) * 4 * t * (1 - t);
  // Jump float drops slightly sharper near end
  const floatDrop = floatWobble ? Math.pow(t, 2.2) * 0.18 * (1 - t) : 0;
  return out.set(x, Math.max(BALL_RADIUS, linY + boost - floatDrop), z);
}

export function dampAngleY(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  const alpha = 1 - Math.exp(-lambda * dt);
  return current + diff * alpha;
}

export function resolveTeamSeparation(
  players: PlayerTokenData[],
  targets: Map<string, { x: number; z: number }>,
  lockedIds: Set<string>,
  minDist = 1.65,
) {
  const teams: TeamSide[] = ['biru', 'oranye'];
  for (const team of teams) {
    const side = players.filter((p) => p.team === team);
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < side.length; i++) {
        for (let j = i + 1; j < side.length; j++) {
          const a = side[i];
          const b = side[j];
          const ta = targets.get(a.id);
          const tb = targets.get(b.id);
          if (!ta || !tb) continue;

          const dx = tb.x - ta.x;
          const dz = tb.z - ta.z;
          const dist = Math.hypot(dx, dz);
          if (dist >= minDist) continue;

          const safeDist = Math.max(dist, 0.001);
          const nx = dist > 0.001 ? dx / safeDist : 1;
          const nz = dist > 0.001 ? dz / safeDist : 0;
          const overlap = minDist - dist;

          const aLocked = lockedIds.has(a.id);
          const bLocked = lockedIds.has(b.id);
          if (aLocked && !bLocked) {
            tb.x += nx * overlap;
            tb.z += nz * overlap;
          } else if (!aLocked && bLocked) {
            ta.x -= nx * overlap;
            ta.z -= nz * overlap;
          } else {
            ta.x -= nx * overlap * 0.5;
            ta.z -= nz * overlap * 0.5;
            tb.x += nx * overlap * 0.5;
            tb.z += nz * overlap * 0.5;
          }

          const ca = clampCourtSpot(ta.x, ta.z, team);
          const cb = clampCourtSpot(tb.x, tb.z, team);
          ta.x = ca.x;
          ta.z = ca.z;
          tb.x = cb.x;
          tb.z = cb.z;
        }
      }
    }
  }
}

export function applyAthletePose(
  rig: PlayerAthleteRig,
  pose: ActionPoseType,
  phaseT: number,
  ambientTime: number,
  dt: number,
  isReceiver = false,
) {
  const breathe = Math.sin(ambientTime * 2.4 + rig.baseFacingY) * 0.015;
  const lambda =
    pose === 'smash' ||
    pose === 'block' ||
    pose === 'approach_jump' ||
    pose === 'fake_jump' ||
    pose === 'jump_serve'
      ? 15
      : 11;
  const smooth = (cur: number, target: number) => THREE.MathUtils.damp(cur, target, lambda, dt);

  let bodyY = 0;
  let torsoX = 0.06;
  let torsoZ = 0;
  let lLegX = -0.06;
  let rLegX = -0.06;
  let lKneeX = 0.12;
  let rKneeX = 0.12;
  let lArmX = -0.18;
  let rArmX = -0.18;
  let lArmZ = 0.16;
  let rArmZ = -0.16;
  let lForeX = -0.35;
  let rForeX = -0.35;
  let headX = 0;

  if (pose === 'idle') {
    bodyY = breathe * 0.5;
    torsoX = 0.07 + breathe * 0.4;
    lLegX = -0.1;
    rLegX = -0.08;
    lKneeX = 0.18;
    rKneeX = 0.15;
    lArmX = -0.22;
    rArmX = -0.22;
    lArmZ = 0.18;
    rArmZ = -0.18;
    lForeX = -0.45;
    rForeX = -0.45;
  } else if (pose === 'ready') {
    const bounce = Math.abs(Math.sin(ambientTime * 4.5 + rig.baseFacingY)) * 0.022;
    bodyY = -0.07 + bounce;
    torsoX = 0.28;
    lLegX = -0.36;
    rLegX = -0.32;
    lKneeX = 0.62;
    rKneeX = 0.58;
    lArmX = -0.76;
    rArmX = -0.76;
    lArmZ = 0.24;
    rArmZ = -0.24;
    lForeX = -0.52;
    rForeX = -0.52;
    headX = -0.22;
  } else if (pose === 'servis_bawah_toss') {
    // Low knee bend, left hand holding ball near waist, right arm swinging FAR BACK!
    const back = Math.min(1, phaseT * 1.4);
    bodyY = -0.14;
    torsoX = 0.34;
    lLegX = -0.46;
    rLegX = 0.12;
    lKneeX = 0.72;
    rKneeX = 0.24;
    lArmX = -0.92;
    lForeX = -0.28;
    rArmX = 0.75 + back * 0.42;
    rForeX = -0.08;
    headX = 0.12;
  } else if (pose === 'servis_bawah') {
    // Textbook pendulum underhand swing straight upward & forward!
    const swing = Math.min(1, phaseT * 2.2);
    bodyY = -0.12 + swing * 0.12;
    torsoX = 0.3 - swing * 0.18;
    lLegX = -0.38 + swing * 0.2;
    rLegX = 0.14;
    lKneeX = 0.62 - swing * 0.34;
    rKneeX = 0.22;
    lArmX = -0.82 + swing * 0.35;
    lForeX = -0.25;
    rArmX = 0.9 - swing * 2.35; // swings smoothly from behind up past chest!
    rForeX = -0.06;
    headX = -0.2;
  } else if (pose === 'servis_toss') {
    const lift = Math.sin(phaseT * Math.PI * 0.85);
    bodyY = -0.05 + lift * 0.08;
    torsoX = 0.04 - lift * 0.12;
    lLegX = -0.22;
    rLegX = 0.16;
    lKneeX = 0.26;
    rKneeX = 0.18;
    lArmX = -1.1 - lift * 0.85;
    lArmZ = 0.08;
    lForeX = -0.15;
    rArmX = -0.45 + lift * 1.15;
    rArmZ = -0.28;
    rForeX = -0.95;
    headX = -0.38;
  } else if (pose === 'jump_serve_toss') {
    // High toss + approach crouch -> leap to peak right at t = 1!
    if (phaseT < 0.5) {
      const k = phaseT / 0.5;
      bodyY = -0.14 * Math.sin(k * Math.PI * 0.5);
      torsoX = 0.22;
      lLegX = -0.38;
      rLegX = 0.22;
      lKneeX = 0.62;
      rKneeX = 0.3;
      lArmX = -1.85;
      rArmX = 0.68;
      rForeX = -0.4;
      headX = -0.42;
    } else {
      const jt = (phaseT - 0.5) / 0.5;
      const arc = Math.sin(jt * Math.PI * 0.5);
      bodyY = arc * 0.88;
      torsoX = -0.28 * arc;
      lLegX = -0.16 * arc;
      rLegX = -0.1 * arc;
      lKneeX = 0.68 * arc;
      rKneeX = 0.78 * arc;
      lArmX = -2.1 * arc;
      rArmX = -2.95 * arc;
      rForeX = -0.58 * arc;
      headX = -0.36;
    }
  } else if (pose === 'servis') {
    const swing = Math.min(1, phaseT * 2.4);
    bodyY = (1 - swing) * 0.08;
    torsoX = -0.12 + swing * 0.34;
    torsoZ = -0.08 * (1 - swing);
    lLegX = -0.28;
    rLegX = 0.18;
    lKneeX = 0.3;
    rKneeX = 0.2;
    lArmX = -1.4 + swing * 0.9;
    lForeX = -0.25;
    rArmX = -2.85 + swing * 2.15;
    rArmZ = -0.2;
    rForeX = -0.1;
    headX = -0.28 + swing * 0.22;
  } else if (pose === 'jump_serve') {
    const snap = Math.min(1, phaseT * 3.4);
    const descent = Math.cos(Math.min(1, phaseT) * Math.PI * 0.5);
    bodyY = Math.max(0, descent * 0.88);
    torsoX = -0.22 * (1 - snap) + 0.44 * snap;
    lLegX = -0.16 * descent - 0.2 * (1 - descent);
    rLegX = -0.12 * descent - 0.18 * (1 - descent);
    lKneeX = 0.66 * descent + 0.36 * (1 - descent);
    rKneeX = 0.74 * descent + 0.36 * (1 - descent);
    lArmX = -1.9 * (1 - snap) - 0.42 * snap;
    rArmX = -2.9 * (1 - snap) - 0.78 * snap;
    rForeX = -0.55 * (1 - snap) - 0.08 * snap;
    headX = -0.24 + snap * 0.2;
  } else if (pose === 'passing' || pose === 'dig') {
    const lowExtra = pose === 'dig' ? 0.1 : 0;
    if (isReceiver) {
      const prep = Math.min(1, phaseT * 1.6);
      bodyY = -(0.12 + lowExtra) * prep;
      torsoX = 0.36 + 0.16 * prep;
      lLegX = -0.46 - lowExtra;
      rLegX = -0.4 - lowExtra;
      lKneeX = 0.84 + lowExtra;
      rKneeX = 0.78 + lowExtra;
      lArmX = -0.92 - prep * 0.22;
      rArmX = -0.92 - prep * 0.22;
      lArmZ = -0.15;
      rArmZ = 0.15;
      lForeX = -0.06;
      rForeX = -0.06;
      headX = -0.32;
    } else {
      const lift = Math.sin(Math.min(1, phaseT * 2.1) * Math.PI * 0.5);
      bodyY = -(0.14 + lowExtra) + lift * 0.12;
      torsoX = 0.48 - lift * 0.2;
      lLegX = -0.48 + lift * 0.22;
      rLegX = -0.42 + lift * 0.2;
      lKneeX = 0.86 - lift * 0.34;
      rKneeX = 0.8 - lift * 0.3;
      lArmX = -1.06 - lift * 0.36;
      rArmX = -1.06 - lift * 0.36;
      lArmZ = -0.15;
      rArmZ = 0.15;
      lForeX = -0.06;
      rForeX = -0.06;
      headX = -0.32 + lift * 0.1;
    }
  } else if (pose === 'passing_atas' || pose === 'tosser') {
    if (isReceiver) {
      bodyY = -0.08;
      torsoX = 0.1;
      lLegX = -0.26;
      rLegX = -0.2;
      lKneeX = 0.46;
      rKneeX = 0.4;
      lArmX = -2.28;
      rArmX = -2.28;
      lArmZ = 0.34;
      rArmZ = -0.34;
      lForeX = -0.82;
      rForeX = -0.82;
      headX = -0.46;
    } else {
      const push = Math.min(1, phaseT * 2.4);
      bodyY = Math.sin(push * Math.PI * 0.7) * 0.16;
      torsoX = -0.06 - Math.sin(push * Math.PI) * 0.1;
      lLegX = -0.18 + push * 0.14;
      rLegX = -0.14 + push * 0.12;
      lKneeX = 0.36 - push * 0.28;
      rKneeX = 0.32 - push * 0.24;
      lArmX = -2.42 - push * 0.45;
      rArmX = -2.42 - push * 0.45;
      lArmZ = 0.28;
      rArmZ = -0.28;
      lForeX = -0.72 + push * 0.56;
      rForeX = -0.72 + push * 0.56;
      headX = -0.42;
    }
  } else if (pose === 'setter_dump') {
    // Quick jump at net pretending to set -> deceptive single-hand flick!
    const arc = Math.sin(Math.min(1, phaseT * 1.15) * Math.PI);
    const snap = Math.min(1, phaseT * 3.0);
    bodyY = arc * 0.62;
    torsoX = -0.08 + snap * 0.24;
    torsoZ = 0.18 * snap;
    lArmX = -2.55 + snap * 0.75;
    rArmX = -2.85 + snap * 0.85;
    lArmZ = 0.24;
    rArmZ = -0.3;
    lForeX = -0.45;
    rForeX = -0.22;
    headX = -0.28;
  } else if (pose === 'approach_jump' || pose === 'fake_jump') {
    if (pose === 'fake_jump') {
      // Decoy jumps sharply mid-phase to fool opposing blocker!
      const arc = Math.sin(Math.max(0, Math.min(1, (phaseT - 0.12) / 0.76)) * Math.PI);
      bodyY = arc * 0.84;
      torsoX = -0.18 * arc;
      lLegX = -0.18 * arc;
      rLegX = -0.14 * arc;
      lKneeX = 0.66 * arc;
      rKneeX = 0.76 * arc;
      lArmX = -2.1 * arc;
      rArmX = -2.88 * arc;
      rForeX = -0.58 * arc;
      headX = -0.28;
    } else if (phaseT < 0.48) {
      const k = phaseT / 0.48;
      bodyY = -0.16 * Math.sin(k * Math.PI * 0.5);
      torsoX = 0.36;
      lLegX = -0.48;
      rLegX = -0.32;
      lKneeX = 0.88;
      rKneeX = 0.68;
      lArmX = 0.45;
      rArmX = 0.58;
      lForeX = -0.4;
      rForeX = -0.4;
      headX = -0.38;
    } else {
      const jumpT = (phaseT - 0.48) / 0.52;
      const arc = Math.sin(jumpT * Math.PI * 0.5);
      bodyY = arc * 0.9;
      torsoX = -0.24 * arc;
      lLegX = -0.18 * arc;
      rLegX = -0.12 * arc;
      lKneeX = 0.68 * arc;
      rKneeX = 0.78 * arc;
      lArmX = -2.2 * arc;
      lForeX = -0.18;
      rArmX = -2.95 * arc;
      rArmZ = -0.28;
      rForeX = -0.68 * arc;
      headX = -0.36;
    }
  } else if (pose === 'smash') {
    const fallT = Math.min(1, phaseT);
    const snap = Math.min(1, phaseT * 3.8);
    const descent = Math.cos(fallT * Math.PI * 0.5);
    bodyY = Math.max(0, descent * 0.9) - (fallT > 0.85 ? (fallT - 0.85) * 0.8 : 0);
    torsoX = -0.22 * (1 - snap) + 0.48 * snap;
    lLegX = -0.18 * descent - 0.25 * (1 - descent);
    rLegX = -0.12 * descent - 0.22 * (1 - descent);
    lKneeX = 0.68 * descent + 0.42 * (1 - descent);
    rKneeX = 0.76 * descent + 0.4 * (1 - descent);
    lArmX = -2.0 * (1 - snap) - 0.45 * snap;
    lForeX = -0.22;
    rArmX = -2.92 * (1 - snap) - 0.78 * snap;
    rArmZ = -0.22;
    rForeX = -0.58 * (1 - snap) - 0.08 * snap;
    headX = -0.24 + snap * 0.18;
  } else if (pose === 'tip_touch') {
    // Starts at peak air, gently flicks fingertips forward instead of violently slamming arm down!
    const fallT = Math.min(1, phaseT);
    const push = Math.min(1, phaseT * 2.0);
    const descent = Math.cos(fallT * Math.PI * 0.5);
    bodyY = Math.max(0, descent * 0.88);
    torsoX = -0.12 + push * 0.2;
    lLegX = -0.16 * descent;
    rLegX = -0.12 * descent;
    lKneeX = 0.56 * descent + 0.25 * (1 - descent);
    rKneeX = 0.62 * descent + 0.25 * (1 - descent);
    lArmX = -1.75 + push * 0.6;
    rArmX = -2.65 + push * 0.55;
    rArmZ = -0.12;
    rForeX = -0.28 + push * 0.18;
    headX = -0.24;
  } else if (pose === 'block_prep') {
    const prep = Math.min(1, phaseT * 1.4);
    if (phaseT > 0.72) {
      const jt = (phaseT - 0.72) / 0.28;
      bodyY = jt * 0.55;
      torsoX = 0.04;
      lArmX = -2.8;
      rArmX = -2.8;
      lArmZ = 0.14;
      rArmZ = -0.14;
      lForeX = -0.1;
      rForeX = -0.1;
    } else {
      bodyY = -0.14 * prep;
      torsoX = 0.2;
      lLegX = -0.34;
      rLegX = -0.34;
      lKneeX = 0.65;
      rKneeX = 0.65;
      lArmX = -1.65;
      rArmX = -1.65;
      lForeX = -0.65;
      rForeX = -0.65;
    }
    headX = -0.32;
  } else if (pose === 'block') {
    const arc = Math.sin(Math.min(1, 0.25 + phaseT * 0.75) * Math.PI);
    bodyY = arc * 0.86;
    torsoX = 0.04;
    lLegX = -0.05;
    rLegX = -0.05;
    lKneeX = 0.14 + arc * 0.16;
    rKneeX = 0.14 + arc * 0.16;
    lArmX = -2.98;
    rArmX = -2.98;
    lArmZ = 0.11;
    rArmZ = -0.11;
    lForeX = -0.04;
    rForeX = -0.04;
    headX = -0.24;
  }

  rig.bodyPivot.position.y = smooth(rig.bodyPivot.position.y, bodyY);
  rig.torsoPivot.rotation.x = smooth(rig.torsoPivot.rotation.x, torsoX);
  rig.torsoPivot.rotation.z = smooth(rig.torsoPivot.rotation.z, torsoZ);
  rig.headPivot.rotation.x = smooth(rig.headPivot.rotation.x, headX);

  rig.leftLegPivot.rotation.x = smooth(rig.leftLegPivot.rotation.x, lLegX);
  rig.rightLegPivot.rotation.x = smooth(rig.rightLegPivot.rotation.x, rLegX);
  rig.leftKneePivot.rotation.x = smooth(rig.leftKneePivot.rotation.x, lKneeX);
  rig.rightKneePivot.rotation.x = smooth(rig.rightKneePivot.rotation.x, rKneeX);

  rig.leftArmPivot.rotation.x = smooth(rig.leftArmPivot.rotation.x, lArmX);
  rig.rightArmPivot.rotation.x = smooth(rig.rightArmPivot.rotation.x, rArmX);
  rig.leftArmPivot.rotation.z = smooth(rig.leftArmPivot.rotation.z, lArmZ);
  rig.rightArmPivot.rotation.z = smooth(rig.rightArmPivot.rotation.z, rArmZ);
  rig.leftForearmPivot.rotation.x = smooth(rig.leftForearmPivot.rotation.x, lForeX);
  rig.rightForearmPivot.rotation.x = smooth(rig.rightForearmPivot.rotation.x, rForeX);

  const s = Math.max(0.55, 1 - rig.bodyPivot.position.y * 0.42);
  rig.shadow.scale.set(s, s, 1);
  (rig.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
    0.18,
    0.46 - rig.bodyPivot.position.y * 0.25,
  );
}
