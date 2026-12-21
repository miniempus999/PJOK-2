import * as THREE from 'three';
import {
  getSoccerPlayerCaption,
  PITCH_DIMENSIONS,
  type SoccerDrillId,
  type SoccerPlayerData,
  type SoccerTeamSide,
  type SoccerWorldDims,
} from './soccerData';
import type { SoccerAthleteRig } from './soccer3dBuilder';

export type SoccerPoseType =
  | 'idle'
  | 'ready'
  | 'run'
  | 'sprint_back'
  | 'jockey'
  | 'dribble'
  | 'pass_inside'
  | 'receive_cushion'
  | 'shoot_windup'
  | 'shoot_kick'
  | 'cross_kick'
  | 'throw_windup'
  | 'throw_release'
  | 'jump_header'
  | 'header_contest'
  | 'gk_ready'
  | 'gk_dive_left'
  | 'gk_dive_right'
  | 'celebrate';

export interface SoccerDrillPhase {
  label: string;
  caption: string;
  duration: number;
  actorId: string;
  actorPose: SoccerPoseType;
  actorMoveTo?: { x: number; z: number };
  receiverId?: string;
  receiverPose?: SoccerPoseType;
  receiverMoveTo?: { x: number; z: number };
  defenderId?: string;
  defenderPose?: SoccerPoseType;
  defenderMoveTo?: { x: number; z: number };
  gkId?: string;
  gkPose?: SoccerPoseType;
  gkMoveTo?: { x: number; z: number };
  /** Extra scripted players (e.g. box crowd during corner kick) */
  extras?: Array<{
    id: string;
    pose: SoccerPoseType;
    moveTo: { x: number; z: number };
  }>;
  ballStart: { x: number; y: number; z: number };
  ballEnd: { x: number; y: number; z: number };
  ballPeakY: number;
  /** Optional lateral curl for realistic banana crossing & corner kick! */
  curveZ?: number;
  arcColor: number;
  showGuide?: boolean;
  isStraightShot?: boolean;
  isGoal?: SoccerTeamSide;
  isDribbleCarry?: boolean;
  /** Ball stays held above thrower's head during throw-in windup */
  isThrowHold?: boolean;
}

export interface SoccerDrillSequence {
  phases: SoccerDrillPhase[];
  totalDuration: number;
}

function pickSoccerPlayer(
  players: SoccerPlayerData[],
  team: SoccerTeamSide,
  preferredRoles: string[],
  fallbackPick: (list: SoccerPlayerData[]) => SoccerPlayerData | undefined,
  excludeIds: string[] = [],
): SoccerPlayerData | null {
  const all = players.filter((p) => p.team === team);
  if (all.length === 0) return null;
  const filtered = all.filter((p) => !excludeIds.includes(p.id));
  const pool = filtered.length > 0 ? filtered : all;
  for (const r of preferredRoles) {
    const found = pool.find((p) => p.roleCode === r);
    if (found) return found;
  }
  return fallbackPick(pool) ?? pool[0];
}

export function buildSoccerDrillSequence(
  drill: SoccerDrillId,
  players: SoccerPlayerData[],
  dims: SoccerWorldDims = PITCH_DIMENSIONS,
): SoccerDrillSequence | null {
  const BALL_R = dims.ballRadius;
  const sx = dims.halfLength / 17;
  const sz = dims.halfWidth / 11;
  const pt = (x: number, z: number) => ({
    x: Number((x * sx).toFixed(2)),
    z: Number((z * sz).toFixed(2)),
  });

  const cbBiru = pickSoccerPlayer(
    players,
    'biru',
    ['CB', 'FB'],
    (l) => [...l].sort((a, b) => a.x - b.x)[1] ?? l[0],
  );
  const fbBiru = pickSoccerPlayer(
    players,
    'biru',
    ['FB', 'WG', 'CM'],
    (l) => [...l].sort((a, b) => b.z - a.z)[0],
    cbBiru ? [cbBiru.id] : [],
  );
  const cmBiru = pickSoccerPlayer(
    players,
    'biru',
    ['CM', 'FB'],
    (l) => l[0],
    cbBiru ? [cbBiru.id] : [],
  );
  const wingBiru = pickSoccerPlayer(
    players,
    'biru',
    ['WG', 'FB', 'CM'],
    (l) => [...l].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0],
    [cbBiru?.id ?? '', cmBiru?.id ?? ''],
  );
  const stBiru = pickSoccerPlayer(
    players,
    'biru',
    ['ST', 'WG', 'CM'],
    (l) => [...l].sort((a, b) => b.x - a.x)[0],
    [cbBiru?.id ?? '', cmBiru?.id ?? ''],
  );
  const defOranye = pickSoccerPlayer(
    players,
    'oranye',
    ['CB', 'FB', 'CM'],
    (l) => l.find((p) => p.roleCode !== 'GK') ?? l[0],
  );
  const def2Oranye = pickSoccerPlayer(
    players,
    'oranye',
    ['FB', 'CB', 'CM'],
    (l) => l.find((p) => p.roleCode !== 'GK') ?? l[0],
    defOranye ? [defOranye.id] : [],
  );
  const gkOranye = pickSoccerPlayer(
    players,
    'oranye',
    ['GK'],
    (l) => [...l].sort((a, b) => b.x - a.x)[0],
  );

  if (!cbBiru || !fbBiru || !cmBiru || !wingBiru || !stBiru || !defOranye || !gkOranye) return null;

  const goalX = dims.halfLength - 0.12;
  const goalPostZ = dims.goalWidth * 0.34;
  const gkLineX = dims.halfLength - 0.95;
  const phases: SoccerDrillPhase[] = [];

  if (drill === 'umpan_dalam') {
    const p1 = pt(-9.8, -3.0);
    const p2 = pt(-3.8, 0.4);
    const p3 = pt(2.2, -2.0);
    const p4 = pt(-4.8, 4.6);

    phases.push(
      {
        label: '1/4 · PASSING DARI BELAKANG',
        caption: `${getSoccerPlayerCaption(cbBiru)} mengalirkan bola datar kaki dalam ke ${getSoccerPlayerCaption(cmBiru)}`,
        duration: 1.25,
        actorId: cbBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: p1,
        receiverId: cmBiru.id,
        receiverPose: 'receive_cushion',
        receiverMoveTo: p2,
        defenderId: defOranye.id,
        defenderPose: 'jockey',
        defenderMoveTo: pt(-1.2, 0.8),
        ballStart: { x: p1.x + 0.5, y: BALL_R, z: p1.z },
        ballEnd: { x: p2.x - 0.5, y: BALL_R, z: p2.z },
        ballPeakY: BALL_R + 0.04,
        arcColor: 0x38bdf8,
        showGuide: true,
      },
      {
        label: '2/4 · TERUSKAN KE DEPAN',
        caption: `${getSoccerPlayerCaption(cmBiru)} membuka kaki dalam & mengoper presisi melewati pressing lawan`,
        duration: 1.15,
        actorId: cmBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: p2,
        receiverId: stBiru.id,
        receiverPose: 'receive_cushion',
        receiverMoveTo: p3,
        defenderId: defOranye.id,
        defenderPose: 'sprint_back',
        defenderMoveTo: pt(3.2, -0.6),
        ballStart: { x: p2.x + 0.5, y: BALL_R, z: p2.z },
        ballEnd: { x: p3.x - 0.5, y: BALL_R, z: p3.z },
        ballPeakY: BALL_R + 0.04,
        arcColor: 0xfacc15,
        showGuide: true,
      },
      {
        label: '3/4 · SWITCH & KONTROL',
        caption: `${getSoccerPlayerCaption(stBiru)} mengalirkan bola ke sisi lebar untuk menghindari jebakan lawan`,
        duration: 1.35,
        actorId: stBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: p3,
        receiverId: wingBiru.id,
        receiverPose: 'receive_cushion',
        receiverMoveTo: p4,
        defenderId: defOranye.id,
        defenderPose: 'run',
        defenderMoveTo: pt(-1.0, 2.8),
        ballStart: { x: p3.x - 0.4, y: BALL_R, z: p3.z + 0.3 },
        ballEnd: { x: p4.x + 0.4, y: BALL_R, z: p4.z - 0.3 },
        ballPeakY: BALL_R + 0.06,
        arcColor: 0x34d399,
        showGuide: true,
      },
      {
        label: '4/4 · KEMBALI KE POROS',
        caption: `${getSoccerPlayerCaption(wingBiru)} mengembalikan bola datar ke ${getSoccerPlayerCaption(cbBiru)}`,
        duration: 1.35,
        actorId: wingBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: p4,
        receiverId: cbBiru.id,
        receiverPose: 'receive_cushion',
        receiverMoveTo: p1,
        defenderId: defOranye.id,
        defenderPose: 'run',
        defenderMoveTo: pt(-5.6, -1.2),
        ballStart: { x: p4.x - 0.4, y: BALL_R, z: p4.z - 0.3 },
        ballEnd: { x: p1.x + 0.4, y: BALL_R, z: p1.z + 0.3 },
        ballPeakY: BALL_R + 0.05,
        arcColor: 0x94a3b8,
        showGuide: true,
      },
    );
  } else if (drill === 'segitiga') {
    const a = pt(-8.6, -3.6);
    const b = pt(-1.4, 0.2);
    const c = pt(-6.8, 4.8);
    const bNext = pt(3.2, 2.2);

    phases.push(
      {
        label: '1/4 · SUDUT 1 (OPER)',
        caption: `${getSoccerPlayerCaption(cbBiru)} membuka segitiga pertama ke tengah`,
        duration: 1.05,
        actorId: cbBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: a,
        receiverId: cmBiru.id,
        receiverPose: 'receive_cushion',
        receiverMoveTo: b,
        defenderId: defOranye.id,
        defenderPose: 'run',
        defenderMoveTo: pt(-2.2, -1.4),
        ballStart: { x: a.x + 0.45, y: BALL_R, z: a.z + 0.25 },
        ballEnd: { x: b.x - 0.45, y: BALL_R, z: b.z - 0.2 },
        ballPeakY: BALL_R + 0.04,
        arcColor: 0x38bdf8,
        showGuide: true,
      },
      {
        label: '2/4 · SUDUT 2 (MOVE!)',
        caption: `${getSoccerPlayerCaption(cmBiru)} oper lalu langsung berlari mencari ruang bebas di belakang bek!`,
        duration: 1.1,
        actorId: cmBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: b,
        receiverId: wingBiru.id,
        receiverPose: 'receive_cushion',
        receiverMoveTo: c,
        defenderId: defOranye.id,
        defenderPose: 'jockey',
        defenderMoveTo: pt(-3.8, 2.2),
        ballStart: { x: b.x - 0.35, y: BALL_R, z: b.z + 0.3 },
        ballEnd: { x: c.x + 0.4, y: BALL_R, z: c.z - 0.25 },
        ballPeakY: BALL_R + 0.04,
        arcColor: 0xfacc15,
        showGuide: true,
      },
      {
        label: '3/4 · SUDUT 3 (TEROBOSAN)',
        caption: `${getSoccerPlayerCaption(wingBiru)} mengirim umpan terobosan segitiga ke ruang lari`,
        duration: 1.15,
        actorId: wingBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: c,
        receiverId: cmBiru.id,
        receiverPose: 'run',
        receiverMoveTo: bNext,
        defenderId: defOranye.id,
        defenderPose: 'sprint_back',
        defenderMoveTo: pt(1.5, 0.8),
        ballStart: { x: c.x + 0.4, y: BALL_R, z: c.z - 0.15 },
        ballEnd: { x: bNext.x - 0.45, y: BALL_R, z: bNext.z },
        ballPeakY: BALL_R + 0.06,
        arcColor: 0x34d399,
        showGuide: true,
      },
      {
        label: '4/4 · ULANGI POLA',
        caption: 'Bola dikembalikan rapi untuk pengulangan segitiga cepat',
        duration: 1.2,
        actorId: cmBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: bNext,
        receiverId: cbBiru.id,
        receiverPose: 'receive_cushion',
        receiverMoveTo: a,
        defenderId: defOranye.id,
        defenderPose: 'run',
        defenderMoveTo: pt(-2.8, -0.4),
        ballStart: { x: bNext.x - 0.5, y: BALL_R, z: bNext.z - 0.2 },
        ballEnd: { x: a.x + 0.4, y: BALL_R, z: a.z + 0.2 },
        ballPeakY: BALL_R + 0.05,
        arcColor: 0x94a3b8,
        showGuide: false,
      },
    );
  } else if (drill === 'dribble_shoot') {
    const startSt = pt(0.5, -1.8);
    const midSt = pt(6.6, -0.8);
    const shootSt = pt(10.8, -0.2);

    phases.push(
      {
        label: '1/4 · UMPAN TEROBOSAN',
        caption: `${getSoccerPlayerCaption(cmBiru)} melepas bola ke jalur lari ${getSoccerPlayerCaption(stBiru)}`,
        duration: 1.0,
        actorId: cmBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: pt(-4.6, 0.6),
        receiverId: stBiru.id,
        receiverPose: 'run',
        receiverMoveTo: startSt,
        defenderId: defOranye.id,
        defenderPose: 'jockey',
        defenderMoveTo: pt(7.2, 1.0),
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: 0 },
        ballStart: { x: -4.2 * sx, y: BALL_R, z: 0.5 * sz },
        ballEnd: { x: startSt.x + 0.35, y: BALL_R, z: startSt.z },
        ballPeakY: BALL_R + 0.05,
        arcColor: 0x38bdf8,
        showGuide: true,
      },
      {
        label: '2/4 · DRIBBLE CEPAT!',
        caption: `${getSoccerPlayerCaption(stBiru)} menggiring kencang melewati pressing ketat bek lawan!`,
        duration: 1.38,
        actorId: stBiru.id,
        actorPose: 'dribble',
        actorMoveTo: midSt,
        defenderId: defOranye.id,
        defenderPose: 'sprint_back',
        defenderMoveTo: pt(8.4, 0.3),
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: -0.35 * sz },
        ballStart: { x: startSt.x + 0.58, y: BALL_R, z: startSt.z },
        ballEnd: { x: midSt.x + 0.58, y: BALL_R, z: midSt.z },
        ballPeakY: BALL_R + 0.04,
        arcColor: 0xfacc15,
        showGuide: true,
        isDribbleCarry: true,
      },
      {
        label: '3/4 · ANCANG-ANCANG TEMBAK',
        caption: 'Kaki tumpuan mantap di samping bola, badan condong ke depan',
        duration: 0.68,
        actorId: stBiru.id,
        actorPose: 'shoot_windup',
        actorMoveTo: shootSt,
        defenderId: defOranye.id,
        defenderPose: 'sprint_back',
        defenderMoveTo: pt(9.5, 0.9),
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: -0.25 * sz },
        ballStart: { x: midSt.x + 0.58, y: BALL_R, z: midSt.z },
        ballEnd: { x: shootSt.x + 0.55, y: BALL_R, z: shootSt.z },
        ballPeakY: BALL_R + 0.02,
        arcColor: 0xf97316,
        showGuide: false,
        isDribbleCarry: true,
      },
      {
        label: '4/4 · SHOOTING GOOOOL!',
        caption: `Tendangan punggung kaki keras ${getSoccerPlayerCaption(stBiru)} melesat ke pojok atas!`,
        duration: 0.65,
        actorId: stBiru.id,
        actorPose: 'shoot_kick',
        actorMoveTo: shootSt,
        defenderId: defOranye.id,
        defenderPose: 'jockey',
        defenderMoveTo: pt(10.0, 0.9),
        gkId: gkOranye.id,
        gkPose: 'gk_dive_left',
        gkMoveTo: { x: gkLineX, z: goalPostZ * 0.85 },
        ballStart: { x: shootSt.x + 0.55, y: BALL_R + 0.05, z: shootSt.z },
        ballEnd: { x: goalX + 0.65, y: dims.goalHeight * 0.72, z: goalPostZ },
        ballPeakY: dims.goalHeight * 0.78,
        arcColor: 0xef4444,
        showGuide: true,
        isStraightShot: true,
        isGoal: 'biru',
      },
      {
        label: 'SELEBRASI GOL!',
        caption: 'Bola merobek jaring gawang — tribun bersorak merayakan gol Tim Biru!',
        duration: 1.15,
        actorId: stBiru.id,
        actorPose: 'celebrate',
        actorMoveTo: pt(11.4, -1.4),
        receiverId: cmBiru.id,
        receiverPose: 'celebrate',
        receiverMoveTo: pt(3.2, 0.8),
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: 0 },
        ballStart: { x: goalX + 0.65, y: dims.goalHeight * 0.72, z: goalPostZ },
        ballEnd: { x: goalX + 0.85, y: BALL_R, z: goalPostZ * 0.75 },
        ballPeakY: dims.goalHeight * 0.72,
        arcColor: 0xef4444,
        showGuide: false,
      },
    );
  } else if (drill === 'crossing_sundul') {
    const wingStart = pt(4.5, 7.6);
    const wingCross = pt(13.8, 8.4);
    const stJump = pt(12.6, 0.0);

    phases.push(
      {
        label: '1/4 · BUKA KE SAYAP',
        caption: `${getSoccerPlayerCaption(cmBiru)} mengalirkan bola lebar ke ${getSoccerPlayerCaption(wingBiru)}`,
        duration: 1.05,
        actorId: cmBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: pt(-2.0, 1.4),
        receiverId: wingBiru.id,
        receiverPose: 'run',
        receiverMoveTo: wingStart,
        defenderId: defOranye.id,
        defenderPose: 'run',
        defenderMoveTo: pt(9.8, 3.0),
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: 0.6 * sz },
        ballStart: { x: -1.5 * sx, y: BALL_R, z: 1.5 * sz },
        ballEnd: { x: wingStart.x + 0.35, y: BALL_R, z: wingStart.z },
        ballPeakY: BALL_R + 0.08,
        arcColor: 0x38bdf8,
        showGuide: true,
      },
      {
        label: '2/4 · SPRINT SAYAP',
        caption: `${getSoccerPlayerCaption(wingBiru)} menggiring cepat menyusuri garis tepi lapangan`,
        duration: 1.28,
        actorId: wingBiru.id,
        actorPose: 'dribble',
        actorMoveTo: wingCross,
        receiverId: stBiru.id,
        receiverPose: 'run',
        receiverMoveTo: pt(10.6, -0.6),
        defenderId: defOranye.id,
        defenderPose: 'sprint_back',
        defenderMoveTo: pt(11.8, 1.1),
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: 0.75 * sz },
        ballStart: { x: wingStart.x + 0.55, y: BALL_R, z: wingStart.z },
        ballEnd: { x: wingCross.x + 0.55, y: BALL_R, z: wingCross.z },
        ballPeakY: BALL_R + 0.04,
        arcColor: 0xfacc15,
        showGuide: true,
        isDribbleCarry: true,
      },
      {
        label: '3/4 · CROSSING MELENGKUNG!',
        caption: 'Umpan silang lambung melengkung masuk ke kotak penalti — bek & striker berduel di udara!',
        duration: 1.25,
        actorId: wingBiru.id,
        actorPose: 'cross_kick',
        actorMoveTo: wingCross,
        receiverId: stBiru.id,
        receiverPose: 'jump_header',
        receiverMoveTo: stJump,
        defenderId: defOranye.id,
        defenderPose: 'header_contest',
        defenderMoveTo: pt(12.2, 1.15),
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: 0.1 },
        ballStart: { x: wingCross.x + 0.35, y: BALL_R + 0.1, z: wingCross.z - 0.3 },
        ballEnd: { x: stJump.x, y: 2.38, z: stJump.z },
        ballPeakY: 4.55,
        curveZ: 2.3 * sz,
        arcColor: 0x34d399,
        showGuide: true,
      },
      {
        label: '4/4 · SUNDULAN GOOOOL!',
        caption: `${getSoccerPlayerCaption(stBiru)} memenangkan duel udara & menyundul tajam dengan dahi!`,
        duration: 0.58,
        actorId: stBiru.id,
        actorPose: 'jump_header',
        actorMoveTo: stJump,
        defenderId: defOranye.id,
        defenderPose: 'ready',
        defenderMoveTo: pt(12.1, 1.2),
        gkId: gkOranye.id,
        gkPose: 'gk_dive_right',
        gkMoveTo: { x: gkLineX, z: -goalPostZ * 0.85 },
        ballStart: { x: stJump.x, y: 2.38, z: stJump.z },
        ballEnd: { x: goalX + 0.65, y: dims.goalHeight * 0.58, z: -goalPostZ },
        ballPeakY: 2.38,
        arcColor: 0xef4444,
        showGuide: true,
        isStraightShot: true,
        isGoal: 'biru',
      },
      {
        label: 'SELEBRASI SUNDULAN!',
        caption: 'Sundulan dahi terarah tidak terjangkau kiper — Gol indah kerja sama sayap!',
        duration: 1.1,
        actorId: stBiru.id,
        actorPose: 'celebrate',
        actorMoveTo: stJump,
        receiverId: wingBiru.id,
        receiverPose: 'celebrate',
        receiverMoveTo: pt(13.0, 5.5),
        ballStart: { x: goalX + 0.65, y: dims.goalHeight * 0.58, z: -goalPostZ },
        ballEnd: { x: goalX + 0.85, y: BALL_R, z: -goalPostZ * 0.72 },
        ballPeakY: dims.goalHeight * 0.58,
        arcColor: 0xef4444,
        showGuide: false,
      },
    );
  } else if (drill === 'lemparan_dalam') {
    // Throw-In (Lemparan Ke Dalam) on the clearly visible near touchline (+Z)!
    const throwSpot = { x: 2.8 * sx, z: dims.halfWidth + 0.55 };
    const recvSpot = pt(6.4, 5.6);
    const runFwd = pt(10.8, 2.2);

    phases.push(
      {
        label: '1/4 · BOLA KELUAR GARIS TEPI',
        caption: `Bola keluar garis samping — ${getSoccerPlayerCaption(fbBiru)} bersiap lemparan ke dalam (throw-in)`,
        duration: 1.05,
        actorId: fbBiru.id,
        actorPose: 'run',
        actorMoveTo: throwSpot,
        receiverId: cmBiru.id,
        receiverPose: 'run',
        receiverMoveTo: pt(4.8, 7.0),
        defenderId: defOranye.id,
        defenderPose: 'jockey',
        defenderMoveTo: pt(6.8, 4.4),
        ballStart: { x: 1.2 * sx, y: BALL_R, z: dims.halfWidth - 1.6 },
        ballEnd: { x: throwSpot.x, y: BALL_R, z: dims.halfWidth + 0.1 },
        ballPeakY: BALL_R + 0.08,
        arcColor: 0x94a3b8,
        showGuide: true,
      },
      {
        label: '2/4 · ANCANG-ANCANG THROW-IN',
        caption: 'Kedua kaki menapak di luar garis tepi, bola diangkat dua tangan di belakang kepala!',
        duration: 0.95,
        actorId: fbBiru.id,
        actorPose: 'throw_windup',
        actorMoveTo: throwSpot,
        receiverId: cmBiru.id,
        receiverPose: 'ready',
        receiverMoveTo: recvSpot,
        defenderId: defOranye.id,
        defenderPose: 'jockey',
        defenderMoveTo: pt(7.2, 4.2),
        ballStart: { x: throwSpot.x, y: 2.38, z: throwSpot.z + 0.12 },
        ballEnd: { x: throwSpot.x, y: 2.38, z: throwSpot.z + 0.12 },
        ballPeakY: 2.38,
        arcColor: 0xfacc15,
        showGuide: false,
        isThrowHold: true,
      },
      {
        label: '3/4 · LEMPARAN DUA TANGAN!',
        caption: `${getSoccerPlayerCaption(fbBiru)} melempar bola dari atas kepala ke ${getSoccerPlayerCaption(cmBiru)} yang membuka ruang`,
        duration: 1.05,
        actorId: fbBiru.id,
        actorPose: 'throw_release',
        actorMoveTo: throwSpot,
        receiverId: cmBiru.id,
        receiverPose: 'receive_cushion',
        receiverMoveTo: recvSpot,
        defenderId: defOranye.id,
        defenderPose: 'run',
        defenderMoveTo: pt(7.6, 5.2),
        ballStart: { x: throwSpot.x, y: 2.28, z: throwSpot.z - 0.15 },
        ballEnd: { x: recvSpot.x, y: 0.72, z: recvSpot.z },
        ballPeakY: 3.1,
        arcColor: 0x38bdf8,
        showGuide: true,
      },
      {
        label: '4/4 · KONTROL & SERANG BALIK',
        caption: `${getSoccerPlayerCaption(cmBiru)} meredam bola lalu mengirim umpan terobosan ke ${getSoccerPlayerCaption(stBiru)}`,
        duration: 1.15,
        actorId: cmBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: recvSpot,
        receiverId: stBiru.id,
        receiverPose: 'run',
        receiverMoveTo: runFwd,
        defenderId: defOranye.id,
        defenderPose: 'sprint_back',
        defenderMoveTo: pt(9.8, 3.0),
        ballStart: { x: recvSpot.x + 0.35, y: BALL_R, z: recvSpot.z - 0.2 },
        ballEnd: { x: runFwd.x - 0.4, y: BALL_R, z: runFwd.z },
        ballPeakY: BALL_R + 0.08,
        arcColor: 0x34d399,
        showGuide: true,
      },
    );
  } else if (drill === 'tendangan_sudut') {
    // Corner Kick (Tendangan Sudut / Crossing dari Garis Pojok!)
    const cornerSpot = { x: dims.halfLength - 0.18, z: dims.halfWidth - 0.18 };
    const stStart = pt(10.6, -1.6);
    const stHeader = pt(13.0, 0.2);
    const defContest = pt(12.8, 1.3);

    const extrasList: Array<{ id: string; pose: SoccerPoseType; moveTo: { x: number; z: number } }> = [
      { id: cmBiru.id, pose: 'run', moveTo: pt(11.6, 2.5) },
    ];
    if (def2Oranye) {
      extrasList.push({ id: def2Oranye.id, pose: 'jockey', moveTo: pt(13.5, -1.8) });
    }

    phases.push(
      {
        label: '1/5 · PERSIAPAN CORNER KICK',
        caption: `${getSoccerPlayerCaption(wingBiru)} meletakkan bola di busur sudut — pemain berjaga ketat di kotak penalti!`,
        duration: 1.15,
        actorId: wingBiru.id,
        actorPose: 'shoot_windup',
        actorMoveTo: { x: cornerSpot.x + 0.55, z: cornerSpot.z + 0.55 },
        receiverId: stBiru.id,
        receiverPose: 'jockey',
        receiverMoveTo: stStart,
        defenderId: defOranye.id,
        defenderPose: 'jockey',
        defenderMoveTo: pt(12.4, 0.5),
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: 0.45 * sz },
        extras: extrasList,
        ballStart: { x: cornerSpot.x, y: BALL_R, z: cornerSpot.z },
        ballEnd: { x: cornerSpot.x, y: BALL_R, z: cornerSpot.z },
        ballPeakY: BALL_R,
        arcColor: 0xfacc15,
        showGuide: false,
      },
      {
        label: '2/5 · CROSSING GARIS POJOK!',
        caption: 'Tendangan sudut melengkung tajam (in-swinger) melambung dari garis pojok ke depan gawang!',
        duration: 1.35,
        actorId: wingBiru.id,
        actorPose: 'cross_kick',
        actorMoveTo: { x: cornerSpot.x + 0.35, z: cornerSpot.z + 0.35 },
        receiverId: stBiru.id,
        receiverPose: 'run',
        receiverMoveTo: stHeader,
        defenderId: defOranye.id,
        defenderPose: 'header_contest',
        defenderMoveTo: defContest,
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: 0.2 * sz },
        extras: extrasList,
        ballStart: { x: cornerSpot.x, y: BALL_R + 0.08, z: cornerSpot.z },
        ballEnd: { x: stHeader.x, y: 2.38, z: stHeader.z },
        ballPeakY: 4.85,
        curveZ: -2.85 * sz,
        arcColor: 0x34d399,
        showGuide: true,
      },
      {
        label: '3/5 · SUNDULAN DUEL UDARA!',
        caption: `${getSoccerPlayerCaption(stBiru)} melompat paling tinggi mengalahkan kawalan bek Oranye!`,
        duration: 0.62,
        actorId: stBiru.id,
        actorPose: 'jump_header',
        actorMoveTo: stHeader,
        defenderId: defOranye.id,
        defenderPose: 'header_contest',
        defenderMoveTo: defContest,
        gkId: gkOranye.id,
        gkPose: 'gk_dive_right',
        gkMoveTo: { x: gkLineX, z: -goalPostZ * 0.85 },
        ballStart: { x: stHeader.x, y: 2.38, z: stHeader.z },
        ballEnd: { x: goalX + 0.68, y: dims.goalHeight * 0.68, z: -goalPostZ },
        ballPeakY: 2.42,
        arcColor: 0xef4444,
        showGuide: true,
        isStraightShot: true,
        isGoal: 'biru',
      },
      {
        label: '4/5 · GOOOOL DARI CORNER!',
        caption: 'Sundulan mematikan hasil tendangan sudut menjebol pojok gawang lawan!',
        duration: 1.25,
        actorId: stBiru.id,
        actorPose: 'celebrate',
        actorMoveTo: stHeader,
        receiverId: wingBiru.id,
        receiverPose: 'celebrate',
        receiverMoveTo: { x: cornerSpot.x - 1.5, z: cornerSpot.z - 2.4 },
        defenderId: defOranye.id,
        defenderPose: 'ready',
        defenderMoveTo: defContest,
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: 0 },
        ballStart: { x: goalX + 0.68, y: dims.goalHeight * 0.68, z: -goalPostZ },
        ballEnd: { x: goalX + 0.88, y: BALL_R, z: -goalPostZ * 0.7 },
        ballPeakY: dims.goalHeight * 0.68,
        arcColor: 0xef4444,
        showGuide: false,
      },
    );
  } else {
    // Tiki-Taka: Rapid 1-touch combination cutting through active pressing defense -> clinical finish!
    const t1 = pt(-9.5, -3.2);
    const t2 = pt(-2.8, 0.6);
    const t3 = pt(2.6, 4.0);
    const t4 = pt(7.4, -1.8);
    const t5 = pt(11.4, 0.5);

    phases.push(
      {
        label: '1/5 · SENTUHAN 1',
        caption: 'Bola digulirkan cepat dari lini belakang memancing pressing lawan',
        duration: 0.72,
        actorId: cbBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: t1,
        receiverId: cmBiru.id,
        receiverPose: 'pass_inside',
        receiverMoveTo: t2,
        defenderId: defOranye.id,
        defenderPose: 'run',
        defenderMoveTo: pt(0.2, 0.5),
        ballStart: { x: t1.x + 0.45, y: BALL_R, z: t1.z },
        ballEnd: { x: t2.x - 0.45, y: BALL_R, z: t2.z },
        ballPeakY: BALL_R + 0.03,
        arcColor: 0x38bdf8,
        showGuide: true,
      },
      {
        label: '2/5 · SENTUHAN 2',
        caption: 'Satu sentuhan melebar membuka sudut segitiga baru',
        duration: 0.68,
        actorId: cmBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: t2,
        receiverId: wingBiru.id,
        receiverPose: 'pass_inside',
        receiverMoveTo: t3,
        defenderId: defOranye.id,
        defenderPose: 'jockey',
        defenderMoveTo: pt(3.4, 1.8),
        ballStart: { x: t2.x + 0.4, y: BALL_R, z: t2.z + 0.2 },
        ballEnd: { x: t3.x - 0.4, y: BALL_R, z: t3.z - 0.2 },
        ballPeakY: BALL_R + 0.03,
        arcColor: 0xfacc15,
        showGuide: true,
      },
      {
        label: '3/5 · WALL-PASS!',
        caption: 'Umpan dinding satu-dua membelah garis pertahanan lawan!',
        duration: 0.68,
        actorId: wingBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: t3,
        receiverId: stBiru.id,
        receiverPose: 'pass_inside',
        receiverMoveTo: t4,
        defenderId: defOranye.id,
        defenderPose: 'sprint_back',
        defenderMoveTo: pt(6.2, 0.5),
        ballStart: { x: t3.x + 0.35, y: BALL_R, z: t3.z - 0.3 },
        ballEnd: { x: t4.x - 0.35, y: BALL_R, z: t4.z + 0.3 },
        ballPeakY: BALL_R + 0.03,
        arcColor: 0x34d399,
        showGuide: true,
      },
      {
        label: '4/5 · TEROBOSAN AKHIR',
        caption: `${getSoccerPlayerCaption(cmBiru)} berlari menerima bola bersih di depan gawang`,
        duration: 0.66,
        actorId: stBiru.id,
        actorPose: 'pass_inside',
        actorMoveTo: t4,
        receiverId: cmBiru.id,
        receiverPose: 'shoot_windup',
        receiverMoveTo: t5,
        defenderId: defOranye.id,
        defenderPose: 'sprint_back',
        defenderMoveTo: pt(9.0, 0.2),
        gkId: gkOranye.id,
        gkPose: 'gk_ready',
        gkMoveTo: { x: gkLineX, z: 0.3 * sz },
        ballStart: { x: t4.x + 0.4, y: BALL_R, z: t4.z + 0.2 },
        ballEnd: { x: t5.x - 0.4, y: BALL_R, z: t5.z },
        ballPeakY: BALL_R + 0.03,
        arcColor: 0xf97316,
        showGuide: true,
      },
      {
        label: '5/5 · TIKI-TAKA GOOOOL!',
        caption: 'Penyelesaian klinis mendatar setelah 5 sentuhan cepat Tim Biru!',
        duration: 0.62,
        actorId: cmBiru.id,
        actorPose: 'shoot_kick',
        actorMoveTo: t5,
        defenderId: defOranye.id,
        defenderPose: 'jockey',
        defenderMoveTo: pt(10.0, 0.4),
        gkId: gkOranye.id,
        gkPose: 'gk_dive_left',
        gkMoveTo: { x: gkLineX, z: goalPostZ * 0.78 },
        ballStart: { x: t5.x + 0.5, y: BALL_R, z: t5.z },
        ballEnd: { x: goalX + 0.68, y: dims.goalHeight * 0.32, z: -goalPostZ },
        ballPeakY: dims.goalHeight * 0.36,
        arcColor: 0xef4444,
        showGuide: true,
        isStraightShot: true,
        isGoal: 'biru',
      },
      {
        label: 'SELEBRASI TIM!',
        caption: 'Kerja sama umpan pendek Tiki-Taka membuahkan gol cantik!',
        duration: 1.08,
        actorId: cmBiru.id,
        actorPose: 'celebrate',
        actorMoveTo: t5,
        receiverId: stBiru.id,
        receiverPose: 'celebrate',
        receiverMoveTo: pt(9.6, -2.0),
        ballStart: { x: goalX + 0.68, y: dims.goalHeight * 0.32, z: -goalPostZ },
        ballEnd: { x: goalX + 0.85, y: BALL_R, z: -goalPostZ * 0.75 },
        ballPeakY: dims.goalHeight * 0.32,
        arcColor: 0xef4444,
        showGuide: false,
      },
    );
  }

  return {
    phases,
    totalDuration: phases.reduce((s, p) => s + p.duration, 0),
  };
}

/**
 * Computes lively, realistic match movement for ALL players on BOTH teams —
 * so teammates make support runs and opponents actively shift, mark, press & recover!
 */
export function computeDynamicMatchTarget(
  player: SoccerPlayerData,
  allPlayers: SoccerPlayerData[],
  ballPos: THREE.Vector3,
  dims: SoccerWorldDims,
  phase: SoccerDrillPhase,
  nearestPresserId: string | null,
  ambientTime: number,
): { x: number; z: number; pose: SoccerPoseType; lambda: number } {
  const maxX = dims.halfLength - 1.0;
  const maxZ = dims.halfWidth - 0.9;
  const clampX = (v: number) => THREE.MathUtils.clamp(v, -maxX, maxX);
  const clampZ = (v: number) => THREE.MathUtils.clamp(v, -maxZ, maxZ);

  const ballFracX = THREE.MathUtils.clamp(ballPos.x / dims.halfLength, -1, 1);
  const ballFracZ = THREE.MathUtils.clamp(ballPos.z / dims.halfWidth, -1, 1);
  const swayX = Math.sin(ambientTime * 1.9 + player.number * 1.3) * 0.65;
  const swayZ = Math.cos(ambientTime * 2.2 + player.number * 0.9) * 0.65;

  // Goalkeepers track the shooting angle dynamically along the goal line!
  if (player.roleCode === 'GK') {
    const goalSide = player.team === 'biru' ? -1 : 1;
    const gx = goalSide * (dims.halfLength - 1.05);
    const gz = THREE.MathUtils.clamp(ballPos.z * 0.36, -dims.goalWidth * 0.36, dims.goalWidth * 0.36);
    return { x: gx, z: gz, pose: 'gk_ready', lambda: 5.5 };
  }

  if (player.team === 'biru') {
    // Uninvolved teammates push up/shift cohesively with the ball like a real attacking block
    const pushFactor =
      player.roleCode === 'ST' || player.roleCode === 'WG'
        ? 4.2
        : player.roleCode === 'CM'
          ? 3.4
          : 2.2;
    const tx = clampX(player.x + ballFracX * pushFactor + swayX);
    const tz = clampZ(player.z + ballFracZ * 2.6 + swayZ);
    const isMovingFast = Math.abs(ballFracX) > 0.32 || phase.isGoal === 'biru';
    return {
      x: tx,
      z: tz,
      pose: phase.isGoal === 'biru' ? 'celebrate' : isMovingFast ? 'run' : 'ready',
      lambda: 3.4,
    };
  }

  // Opponent (TIM ORANYE): real defensive pressing, man-marking & compact shifting!
  if (player.id === nearestPresserId) {
    // Closest opponent actively closes down the ball carrier!
    const dist = Math.hypot(ballPos.x - player.x, ballPos.z - player.z);
    const dx = ballPos.x - player.x;
    const dz = ballPos.z - player.z;
    const len = Math.hypot(dx, dz) || 1;
    const stopGap = 1.65;
    const tx = clampX(ballPos.x - (dx / len) * stopGap);
    const tz = clampZ(ballPos.z - (dz / len) * stopGap);
    return {
      x: tx,
      z: tz,
      pose: dist < 3.4 ? 'jockey' : 'run',
      lambda: 4.8,
    };
  }

  // Defenders mark the nearest Biru attacker goal-side!
  if (player.roleCode === 'CB' || player.roleCode === 'FB') {
    const attackers = allPlayers.filter(
      (p) => p.team === 'biru' && (p.roleCode === 'ST' || p.roleCode === 'WG' || p.roleCode === 'CM'),
    );
    const pick = attackers[player.number % Math.max(1, attackers.length)];
    if (pick) {
      const mx = clampX(pick.x * 0.55 + dims.halfLength * 0.25 + ballFracX * 2.4 + swayX * 0.45);
      const mz = clampZ(pick.z * 0.72 + ballFracZ * 1.4 + swayZ * 0.45);
      return {
        x: mx,
        z: mz,
        pose: ballFracX > 0.2 ? 'sprint_back' : 'jockey',
        lambda: 3.9,
      };
    }
  }

  // Midfielders & forwards compactly shift back to defend / prepare counter
  const shiftX = ballFracX * 4.5 + swayX;
  const shiftZ = ballFracZ * 3.1 + swayZ;
  return {
    x: clampX(player.x + shiftX),
    z: clampZ(player.z + shiftZ),
    pose: ballFracX > 0.1 ? 'sprint_back' : 'run',
    lambda: 3.6,
  };
}

export function sampleSoccerBallArc(
  phase: SoccerDrillPhase,
  localT: number,
  out: THREE.Vector3,
  dims: SoccerWorldDims = PITCH_DIMENSIONS,
): THREE.Vector3 {
  const BALL_R = dims.ballRadius;
  const t = THREE.MathUtils.clamp(localT, 0, 1);
  const { ballStart, ballEnd, ballPeakY, curveZ, isStraightShot, isThrowHold } = phase;

  if (isThrowHold) {
    return out.set(ballStart.x, ballStart.y, ballStart.z);
  }

  const x = ballStart.x + (ballEnd.x - ballStart.x) * t;
  const curve = (curveZ ?? 0) * Math.sin(t * Math.PI);
  const z = ballStart.z + (ballEnd.z - ballStart.z) * t + curve;
  const linY = ballStart.y + (ballEnd.y - ballStart.y) * t;

  if (isStraightShot) {
    const sag = 0.06 * 4 * t * (1 - t);
    return out.set(x, Math.max(BALL_R, linY - sag), z);
  }

  const basePeak = Math.max(ballPeakY, Math.max(ballStart.y, ballEnd.y));
  const midLin = (ballStart.y + ballEnd.y) * 0.5;
  const boost = Math.max(0, basePeak - midLin) * 4 * t * (1 - t);
  return out.set(x, Math.max(BALL_R, linY + boost), z);
}

export function dampAngleY(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export function applySoccerAthletePose(
  rig: SoccerAthleteRig,
  pose: SoccerPoseType,
  phaseT: number,
  ambientTime: number,
  dt: number,
) {
  const breathe = Math.sin(ambientTime * 2.4 + rig.baseFacingY) * 0.015;
  const lambda =
    pose === 'shoot_kick' ||
    pose === 'cross_kick' ||
    pose === 'jump_header' ||
    pose === 'header_contest' ||
    pose === 'throw_release' ||
    pose === 'gk_dive_left' ||
    pose === 'gk_dive_right'
      ? 16
      : 11;
  const smooth = (cur: number, target: number) => THREE.MathUtils.damp(cur, target, lambda, dt);

  let bodyY = 0;
  let bodyRotZ = 0;
  let torsoX = 0.06;
  let lLegX = -0.06;
  let rLegX = -0.06;
  let lKneeX = 0.12;
  let rKneeX = 0.12;
  let lArmX = -0.16;
  let rArmX = -0.16;
  let lArmZ = 0.18;
  let rArmZ = -0.18;
  let lForeX = -0.35;
  let rForeX = -0.35;
  let headX = 0;

  if (pose === 'idle') {
    bodyY = breathe * 0.5;
    torsoX = 0.06 + breathe * 0.4;
    lLegX = -0.08;
    rLegX = -0.06;
    lKneeX = 0.16;
    rKneeX = 0.14;
  } else if (pose === 'ready' || pose === 'gk_ready') {
    const bounce = Math.abs(Math.sin(ambientTime * 5.2 + rig.baseFacingY)) * 0.025;
    bodyY = -0.08 + bounce;
    torsoX = pose === 'gk_ready' ? 0.3 : 0.2;
    lLegX = -0.34;
    rLegX = -0.3;
    lKneeX = 0.62;
    rKneeX = 0.58;
    lArmX = pose === 'gk_ready' ? -0.9 : -0.45;
    rArmX = pose === 'gk_ready' ? -0.9 : -0.45;
    lArmZ = pose === 'gk_ready' ? 0.42 : 0.25;
    rArmZ = pose === 'gk_ready' ? -0.42 : -0.25;
    lForeX = -0.6;
    rForeX = -0.6;
    headX = -0.2;
  } else if (pose === 'jockey') {
    // Low defensive side-shuffle stance arms wide open
    const shuffle = Math.sin(ambientTime * 7.8 + rig.baseFacingY) * 0.04;
    bodyY = -0.12 + Math.abs(shuffle);
    torsoX = 0.32;
    lLegX = -0.42 + shuffle * 2;
    rLegX = -0.34 - shuffle * 2;
    lKneeX = 0.72;
    rKneeX = 0.68;
    lArmX = -0.65;
    rArmX = -0.65;
    lArmZ = 0.62;
    rArmZ = -0.62;
    lForeX = -0.45;
    rForeX = -0.45;
    headX = -0.22;
  } else if (pose === 'run' || pose === 'dribble' || pose === 'sprint_back') {
    const freq = pose === 'dribble' ? 12.5 : pose === 'sprint_back' ? 14.0 : 10.8;
    const stride = Math.sin(ambientTime * freq + rig.baseFacingY);
    bodyY = Math.abs(stride) * (pose === 'sprint_back' ? 0.1 : 0.08);
    torsoX = pose === 'sprint_back' ? 0.34 : pose === 'dribble' ? 0.26 : 0.22;
    lLegX = stride * 0.68;
    rLegX = -stride * 0.68;
    lKneeX = Math.max(0.12, -stride * 0.74 + 0.32);
    rKneeX = Math.max(0.12, stride * 0.74 + 0.32);
    lArmX = -stride * 0.58;
    rArmX = stride * 0.58;
    lForeX = -0.82;
    rForeX = -0.82;
  } else if (pose === 'pass_inside') {
    const swing = Math.sin(Math.min(1, phaseT * 2.1) * Math.PI * 0.8);
    torsoX = 0.16;
    lLegX = -0.22;
    lKneeX = 0.36;
    rLegX = 0.42 - swing * 1.1;
    rKneeX = 0.35 - swing * 0.18;
    lArmX = -0.3;
    lArmZ = 0.4;
    rArmX = 0.22;
    rArmZ = -0.32;
  } else if (pose === 'receive_cushion') {
    const give = Math.sin(Math.min(1, phaseT * 1.6) * Math.PI);
    bodyY = -0.06 * give;
    torsoX = 0.22;
    lLegX = -0.28;
    lKneeX = 0.48;
    rLegX = -0.4 + give * 0.36;
    rKneeX = 0.42;
    lArmZ = 0.38;
    rArmZ = -0.38;
  } else if (pose === 'throw_windup') {
    // Classic FIFA throw-in windup: both feet firmly planted, arms arched far behind head!
    bodyY = 0;
    torsoX = -0.34;
    lLegX = -0.14;
    rLegX = 0.12;
    lKneeX = 0.18;
    rKneeX = 0.16;
    lArmX = -3.0;
    rArmX = -3.0;
    lArmZ = 0.12;
    rArmZ = -0.12;
    lForeX = -0.65;
    rForeX = -0.65;
    headX = -0.18;
  } else if (pose === 'throw_release') {
    // Whip both arms forward over head cleanly keeping both feet on turf!
    const snap = Math.min(1, phaseT * 2.8);
    bodyY = 0;
    torsoX = -0.28 + snap * 0.62;
    lLegX = -0.12;
    rLegX = 0.12;
    lKneeX = 0.14;
    rKneeX = 0.14;
    lArmX = -3.0 + snap * 1.65;
    rArmX = -3.0 + snap * 1.65;
    lArmZ = 0.1;
    rArmZ = -0.1;
    lForeX = -0.25;
    rForeX = -0.25;
    headX = 0.15;
  } else if (pose === 'shoot_windup') {
    bodyY = -0.08;
    torsoX = 0.26;
    lLegX = -0.26;
    lKneeX = 0.42;
    rLegX = 0.85;
    rKneeX = 0.92;
    lArmX = -0.58;
    lArmZ = 0.52;
    rArmX = 0.42;
    rArmZ = -0.34;
  } else if (pose === 'shoot_kick' || pose === 'cross_kick') {
    const snap = Math.min(1, phaseT * 3.0);
    bodyY = Math.sin(snap * Math.PI) * 0.12;
    torsoX = pose === 'cross_kick' ? -0.14 : 0.28;
    lLegX = -0.22;
    lKneeX = 0.28;
    rLegX = 0.85 - snap * 2.05;
    rKneeX = 0.85 - snap * 0.65;
    lArmX = -0.78 + snap * 0.35;
    lArmZ = 0.56;
    rArmX = 0.35 - snap * 0.9;
    rArmZ = -0.45;
  } else if (pose === 'jump_header' || pose === 'header_contest') {
    const arc = Math.sin(Math.min(1, phaseT) * Math.PI);
    bodyY = arc * (pose === 'jump_header' ? 0.94 : 0.72);
    torsoX = -0.25 * (1 - phaseT) + 0.38 * phaseT;
    lLegX = -0.18 * arc;
    rLegX = -0.1 * arc;
    lKneeX = 0.72 * arc;
    rKneeX = 0.82 * arc;
    lArmX = -0.65;
    rArmX = -0.65;
    lArmZ = 0.76;
    rArmZ = -0.76;
    headX = -0.35 + phaseT * 0.82;
  } else if (pose === 'gk_dive_left' || pose === 'gk_dive_right') {
    const dir = pose === 'gk_dive_left' ? 1 : -1;
    const arc = Math.sin(Math.min(1, phaseT * 1.15) * Math.PI);
    bodyY = arc * 0.62;
    bodyRotZ = dir * Math.min(1, phaseT * 2.2) * 1.18;
    lArmX = -2.45;
    rArmX = -2.45;
    lArmZ = 0.2;
    rArmZ = -0.2;
    lForeX = -0.12;
    rForeX = -0.12;
    lLegX = 0.16;
    rLegX = 0.24;
  } else if (pose === 'celebrate') {
    const jump = Math.abs(Math.sin(ambientTime * 8.5 + rig.baseFacingY)) * 0.34;
    bodyY = jump;
    torsoX = -0.1;
    lArmX = -2.75;
    rArmX = -2.75;
    lArmZ = 0.35;
    rArmZ = -0.35;
    lForeX = -0.25;
    rForeX = -0.25;
  }

  rig.bodyPivot.position.y = smooth(rig.bodyPivot.position.y, bodyY);
  rig.bodyPivot.rotation.z = smooth(rig.bodyPivot.rotation.z, bodyRotZ);
  rig.torsoPivot.rotation.x = smooth(rig.torsoPivot.rotation.x, torsoX);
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
  rig.headPivot.rotation.x = smooth(rig.headPivot.rotation.x, headX);
}
