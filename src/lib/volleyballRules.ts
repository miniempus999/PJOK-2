import {
  type MetricResult,
  type MetricStatus,
  type PosePoint,
  type ReferencePoseRecord,
  type TechniqueEvaluation,
  type TechniqueId,
  type TechniqueSpec,
  type ViewAngle,
} from '../types/pjok';
import { compute3DJointAngle, computeJointAngle, POSE_IDX } from './poseMapping';

export const TECHNIQUE_SPECS: TechniqueSpec[] = [
  {
    id: 'passing_bawah',
    title: 'Passing Bawah',
    shortTitle: 'Passing Bawah',
    cameraAngle: 'Menghadap depan laptop/PID (opsi samping tersedia)',
    summary:
      'Menghadap langsung ke arah datangnya bola: uji kerapatan pergelangan tangan, kelurusan siku 3D, kuda-kuda lutut, dan keseimbangan bahu.',
    idealSteps: [
      'Berdiri menghadap layar (jarak 1,8–3 m) sehingga bahu sampai lutut/kaki terlihat.',
      'Rapatkan kedua pergelangan tangan lurus di tengah depan badan.',
      'Tekuk kedua lutut dan buka kaki selebar bahu untuk kuda-kuda stabil.',
      'Tahan sikap ideal 1,5 detik atau sambut bola virtual saat mencapai lingkaran target.',
    ],
    commonMistakes: [
      'Kedua tangan renggang atau tidak sejajar di depan badan.',
      'Siku masih menekuk saat menyambut bola.',
      'Bahu miring sebelah sehingga pantulan bola melenceng.',
    ],
  },
  {
    id: 'passing_atas',
    title: 'Passing Atas',
    shortTitle: 'Passing Atas',
    cameraAngle: 'Menghadap depan laptop/PID (jarak 1,8–3 m)',
    summary:
      'Uji posisi kedua tangan di atas dahi, sudut siku 3D membentuk mangkuk, pegas lutut, dan keseimbangan bahu.',
    idealSteps: [
      'Berdiri menghadap layar dan tatap ke arah datangnya bola di atas dahi.',
      'Angkat kedua tangan di atas atau sedikit di depan dahi.',
      'Tekuk kedua siku membentuk sudut siap dorong (75°–128°).',
      'Buka kaki selebar bahu dengan lutut sedikit menekuk.',
    ],
    commonMistakes: [
      'Tangan terlalu rendah di depan dada, bukan di atas dahi.',
      'Siku terlalu lurus atau terlalu rapat sebelum bola datang.',
      'Bahu miring sehingga arah dorongan bola tidak simetris.',
    ],
  },
  {
    id: 'servis_bawah',
    title: 'Servis Bawah',
    shortTitle: 'Servis Bawah',
    cameraAngle: 'Menghadap depan laptop/PID (opsi samping tersedia)',
    summary:
      'Uji kesiapan tangan pemukul lurus, tangan penyangga bola di depan badan, kuda-kuda kaki, dan keseimbangan bahu.',
    idealSteps: [
      'Berdiri menghadap layar dengan posisi kaki dibuka untuk keseimbangan.',
      'Satu tangan memegang/menyangga bola di depan pinggang–dada.',
      'Lengan pemukul lurus mengayun dari bawah ke depan.',
      'Gunakan mode Samping bila guru ingin menyoroti sudut ayunan ke belakang.',
    ],
    commonMistakes: [
      'Tangan pemukul menekuk saat mengayun.',
      'Posisi kaki terlalu rapat sehingga badan mudah goyah.',
      'Tangan penyangga bola terlalu tinggi atau jauh dari tengah badan.',
    ],
  },
  {
    id: 'servis_atas',
    title: 'Servis Atas',
    shortTitle: 'Servis Atas',
    cameraAngle: 'Menghadap depan laptop/PID (opsi samping tersedia)',
    summary:
      'Uji tinggi tangan pemukul di atas bahu/kepala, kesiapan siku kanan, posisi tangan pelambung, dan keseimbangan bahu.',
    idealSteps: [
      'Berdiri menghadap layar dengan kuda-kuda kaki stabil selebar bahu.',
      'Lambungkan bola lurus ke atas agak di depan bahu kanan dengan tangan kiri.',
      'Angkat tangan kanan tinggi di atas kepala dengan siku terbuka siap memukul.',
      'Pukul bola menggunakan telapak tangan terbuka mengarah ke depan atas.',
    ],
    commonMistakes: [
      'Lambungan bola terlalu rendah atau terlalu jauh ke belakang.',
      'Tangan pemukul masih rendah sejajar dada saat perkenaan.',
      'Keseimbangan bahu miring berlebihan saat mengayun.',
    ],
  },
];

export function getTechniqueSpec(id: TechniqueId): TechniqueSpec {
  return TECHNIQUE_SPECS.find((t) => t.id === id) ?? TECHNIQUE_SPECS[0];
}

function isVisible(p: PosePoint | undefined, minVis = 0.42): boolean {
  return !!p && (p.visibility === undefined || p.visibility >= minVis);
}

/**
 * Stricter check used for lower-body joints (knees/ankles) so MediaPipe guesses
 * near/below the bottom frame edge never trigger hallucinated knee angles.
 */
function isInFrame(p: PosePoint | undefined, minVis = 0.68): boolean {
  if (!p) return false;
  if (p.visibility !== undefined && p.visibility < minVis) return false;
  return p.x >= 0.02 && p.x <= 0.98 && p.y >= 0.02 && p.y <= 0.935;
}

function pickBestSide(pose: PosePoint[]): 'kiri' | 'kanan' {
  const leftKeys = [
    POSE_IDX.LEFT_SHOULDER,
    POSE_IDX.LEFT_ELBOW,
    POSE_IDX.LEFT_WRIST,
    POSE_IDX.LEFT_HIP,
    POSE_IDX.LEFT_KNEE,
    POSE_IDX.LEFT_ANKLE,
  ];
  const rightKeys = [
    POSE_IDX.RIGHT_SHOULDER,
    POSE_IDX.RIGHT_ELBOW,
    POSE_IDX.RIGHT_WRIST,
    POSE_IDX.RIGHT_HIP,
    POSE_IDX.RIGHT_KNEE,
    POSE_IDX.RIGHT_ANKLE,
  ];
  const leftVis = leftKeys.reduce((s, i) => s + (pose[i]?.visibility ?? 0.5), 0);
  const rightVis = rightKeys.reduce((s, i) => s + (pose[i]?.visibility ?? 0.5), 0);
  // Most students are right-hand dominant: prefer kanan unless kiri is noticeably clearer
  return rightVis >= leftVis - 0.35 ? 'kanan' : 'kiri';
}

function jointAngleWith3DFallback(
  pose: PosePoint[],
  worldPose: PosePoint[] | null | undefined,
  aIdx: number,
  bIdx: number,
  cIdx: number,
  aspectRatio: number,
  prefer3D: boolean,
): number | null {
  if (!isVisible(pose[aIdx]) || !isVisible(pose[bIdx]) || !isVisible(pose[cIdx])) {
    return null;
  }
  if (prefer3D && worldPose && worldPose[aIdx] && worldPose[bIdx] && worldPose[cIdx]) {
    const angle3D = compute3DJointAngle(worldPose[aIdx], worldPose[bIdx], worldPose[cIdx]);
    if (angle3D !== null) return angle3D;
  }
  return computeJointAngle(pose[aIdx], pose[bIdx], pose[cIdx], aspectRatio);
}

function scoreRange(
  value: number | null,
  idealMin: number,
  idealMax: number,
  nearMin: number,
  nearMax: number,
  lowMsg: string,
  highMsg: string,
  okMsg: string,
): { status: MetricStatus; score: number; feedback: string } {
  if (value === null) {
    return { status: 'tidak_terlihat', score: 0, feedback: 'Pastikan sendi terlihat kamera' };
  }
  if (value >= idealMin && value <= idealMax) {
    const mid = (idealMin + idealMax) / 2;
    const half = Math.max(1, (idealMax - idealMin) / 2);
    const closeness = 1 - Math.abs(value - mid) / half;
    return { status: 'ideal', score: Math.round(90 + closeness * 10), feedback: okMsg };
  }
  if (value >= nearMin && value < idealMin) {
    const ratio = (value - nearMin) / Math.max(1, idealMin - nearMin);
    return { status: 'hampir', score: Math.round(62 + ratio * 25), feedback: lowMsg };
  }
  if (value > idealMax && value <= nearMax) {
    const ratio = (nearMax - value) / Math.max(1, nearMax - idealMax);
    return { status: 'hampir', score: Math.round(62 + ratio * 25), feedback: highMsg };
  }
  if (value < nearMin) {
    const diff = nearMin - value;
    return { status: 'koreksi', score: Math.max(15, Math.round(55 - diff * 1.1)), feedback: lowMsg };
  }
  const diff = value - nearMax;
  return { status: 'koreksi', score: Math.max(15, Math.round(55 - diff * 1.1)), feedback: highMsg };
}

function overallStatusFromScore(score: number, allMissing: boolean): MetricStatus {
  if (allMissing) return 'tidak_terlihat';
  if (score >= 85) return 'ideal';
  if (score >= 62) return 'hampir';
  return 'koreksi';
}

export function evaluateTechnique(
  techniqueId: TechniqueId,
  pose: PosePoint[],
  aspectRatio: number,
  viewAngle: ViewAngle = 'depan',
  worldPose?: PosePoint[] | null,
  referencePose?: ReferencePoseRecord | null,
): TechniqueEvaluation {
  const isFront = viewAngle === 'depan';
  const side = pickBestSide(pose);
  const sIdx = side === 'kiri' ? POSE_IDX.LEFT_SHOULDER : POSE_IDX.RIGHT_SHOULDER;
  const eIdx = side === 'kiri' ? POSE_IDX.LEFT_ELBOW : POSE_IDX.RIGHT_ELBOW;
  const wIdx = side === 'kiri' ? POSE_IDX.LEFT_WRIST : POSE_IDX.RIGHT_WRIST;
  const hIdx = side === 'kiri' ? POSE_IDX.LEFT_HIP : POSE_IDX.RIGHT_HIP;
  const kIdx = side === 'kiri' ? POSE_IDX.LEFT_KNEE : POSE_IDX.RIGHT_KNEE;
  const aIdx = side === 'kiri' ? POSE_IDX.LEFT_ANKLE : POSE_IDX.RIGHT_ANKLE;

  const shL = pose[POSE_IDX.LEFT_SHOULDER];
  const shR = pose[POSE_IDX.RIGHT_SHOULDER];
  const wrL = pose[POSE_IDX.LEFT_WRIST];
  const wrR = pose[POSE_IDX.RIGHT_WRIST];
  const hipL = pose[POSE_IDX.LEFT_HIP];
  const hipR = pose[POSE_IDX.RIGHT_HIP];
  const ankL = pose[POSE_IDX.LEFT_ANKLE];
  const ankR = pose[POSE_IDX.RIGHT_ANKLE];
  const shoulder = pose[sIdx];
  const hip = pose[hIdx];
  const wrist = pose[wIdx];

  const metrics: MetricResult[] = [];

  if (techniqueId === 'passing_bawah') {
    if (isFront) {
      // 1. Kerapatan kedua pergelangan tangan (key front-view passing bawah cue!)
      let gapVal: number | null = null;
      let gapEval: { status: MetricStatus; score: number; feedback: string } = {
        status: 'tidak_terlihat',
        score: 0,
        feedback: 'Tampilkan kedua tangan ke kamera',
      };
      if (isVisible(wrL, 0.35) && isVisible(wrR, 0.35) && isVisible(shL) && isVisible(shR)) {
        const shWidth = Math.max(0.06, Math.abs(shR.x - shL.x) * aspectRatio);
        const wrDist = Math.hypot((wrL.x - wrR.x) * aspectRatio, wrL.y - wrR.y);
        gapVal = Math.round((wrDist / shWidth) * 100);
        gapEval = scoreRange(
          gapVal,
          0,
          22,
          0,
          38,
          'Rapatkan kedua pergelangan tangan',
          'Rapatkan kedua pergelangan tangan di tengah',
          'Kedua tangan rapat ideal',
        );
      }
      metrics.push({
        id: 'wrist_gap',
        label: 'Kerapatan tangan',
        value: gapVal,
        unit: '%',
        targetText: '≤ 22%',
        ...gapEval,
      });

      // 2. Sudut siku 3D (true bend from front view via worldLandmarks!)
      const elbowAngle = jointAngleWith3DFallback(
        pose,
        worldPose,
        sIdx,
        eIdx,
        wIdx,
        aspectRatio,
        true,
      );
      const elbowEval = scoreRange(
        elbowAngle,
        164,
        180,
        148,
        185,
        'Kunci dan luruskan siku',
        'Siku sudah lurus',
        'Siku lurus terkunci baik',
      );
      metrics.push({
        id: 'elbow',
        label: 'Kelurusan siku',
        value: elbowAngle !== null ? Math.round(elbowAngle) : null,
        unit: '°',
        targetText: '164°–180°',
        ...elbowEval,
        angleTriplet: [sIdx, eIdx, wIdx],
      });

      // 3. Tinggi pergelangan tangan di depan badan
      let wristHeightVal: number | null = null;
      let wristHeightEval: { status: MetricStatus; score: number; feedback: string } = {
        status: 'tidak_terlihat',
        score: 0,
        feedback: 'Tampilkan tangan dan pinggang',
      };
      if (isVisible(wrL, 0.35) && isVisible(wrR, 0.35) && isVisible(shL) && isVisible(hipL)) {
        const midShY = (shL.y + (shR?.y ?? shL.y)) / 2;
        const midHipY = (hipL.y + (hipR?.y ?? hipL.y)) / 2;
        const midWrY = (wrL.y + wrR.y) / 2;
        const torsoLen = Math.max(0.08, Math.abs(midHipY - midShY));
        wristHeightVal = Math.round(((midWrY - midShY) / torsoLen) * 100);
        wristHeightEval = scoreRange(
          wristHeightVal,
          55,
          112,
          32,
          136,
          'Turunkan tangan di depan dada–pinggang',
          'Angkat tangan sejajar pinggang–dada',
          'Tinggi tangan pas',
        );
      }
      metrics.push({
        id: 'wrist_height',
        label: 'Tinggi tangan',
        value: wristHeightVal,
        unit: '%',
        targetText: '55%–112%',
        ...wristHeightEval,
      });

      // 4. Tekukan lutut 3D (hanya dihitung bila lutut & mata kaki benar-benar terlihat utuh di dalam frame)
      const legsClearlyInFrame =
        isInFrame(pose[hIdx], 0.55) &&
        isInFrame(pose[kIdx], 0.62) &&
        isInFrame(pose[aIdx], 0.68);
      const kneeAngle = legsClearlyInFrame
        ? jointAngleWith3DFallback(
            pose,
            worldPose,
            hIdx,
            kIdx,
            aIdx,
            aspectRatio,
            true,
          )
        : null;
      if (legsClearlyInFrame && kneeAngle !== null) {
        const kneeEval = scoreRange(
          kneeAngle,
          104,
          152,
          88,
          168,
          'Angkat lutut sedikit',
          'Tekuk lutut lebih rendah',
          'Kuda-kuda lutut mantap',
        );
        metrics.push({
          id: 'knee',
          label: 'Tekukan lutut',
          value: Math.round(kneeAngle),
          unit: '°',
          targetText: '104°–152°',
          ...kneeEval,
          angleTriplet: [hIdx, kIdx, aIdx],
        });
      } else {
        // Fallback when user sits/stands close to laptop webcam and ankles aren't visible
        let tiltVal: number | null = null;
        let tiltEval: { status: MetricStatus; score: number; feedback: string } = {
          status: 'tidak_terlihat',
          score: 0,
          feedback: 'Tampilkan kedua bahu ke kamera',
        };
        if (isVisible(shL) && isVisible(shR)) {
          const dx = Math.abs(shR.x - shL.x) * aspectRatio;
          const dy = Math.abs(shR.y - shL.y);
          tiltVal = Math.round((Math.atan2(dy, Math.max(0.01, dx)) * 180) / Math.PI);
          tiltEval = scoreRange(
            tiltVal,
            0,
            9,
            0,
            16,
            'Sejajarkan kedua bahu',
            'Sejajarkan kedua bahu',
            'Bahu sejajar seimbang',
          );
        }
        metrics.push({
          id: 'shoulder_level',
          label: 'Kesejajaran bahu',
          value: tiltVal,
          unit: '°',
          targetText: '0°–9°',
          ...tiltEval,
        });
      }
    } else {
      // Side view (classic biomechanics check)
      const elbowAngle = jointAngleWith3DFallback(
        pose,
        worldPose,
        sIdx,
        eIdx,
        wIdx,
        aspectRatio,
        false,
      );
      const elbowEval = scoreRange(
        elbowAngle,
        160,
        180,
        144,
        185,
        'Luruskan siku kedua lengan',
        'Lengan sudah lurus',
        'Siku lurus dengan baik',
      );
      metrics.push({
        id: 'elbow',
        label: 'Sudut siku',
        value: elbowAngle !== null ? Math.round(elbowAngle) : null,
        unit: '°',
        targetText: '160°–180°',
        ...elbowEval,
        angleTriplet: [sIdx, eIdx, wIdx],
      });

      const kneeAngle = jointAngleWith3DFallback(
        pose,
        worldPose,
        hIdx,
        kIdx,
        aIdx,
        aspectRatio,
        false,
      );
      const kneeEval = scoreRange(
        kneeAngle,
        102,
        142,
        86,
        158,
        'Sedikit angkat lutut agar stabil',
        'Tekuk lutut lebih rendah',
        'Kuda-kuda lutut pas',
      );
      metrics.push({
        id: 'knee',
        label: 'Tekukan lutut',
        value: kneeAngle !== null ? Math.round(kneeAngle) : null,
        unit: '°',
        targetText: '102°–142°',
        ...kneeEval,
        angleTriplet: [hIdx, kIdx, aIdx],
      });

      const torsoAngle = jointAngleWith3DFallback(
        pose,
        worldPose,
        sIdx,
        hIdx,
        kIdx,
        aspectRatio,
        false,
      );
      const torsoEval = scoreRange(
        torsoAngle,
        88,
        138,
        72,
        156,
        'Badan terlalu membungkuk',
        'Condongkan badan ke depan',
        'Sudut badan ideal',
      );
      metrics.push({
        id: 'torso',
        label: 'Sudut badan',
        value: torsoAngle !== null ? Math.round(torsoAngle) : null,
        unit: '°',
        targetText: '88°–138°',
        ...torsoEval,
        angleTriplet: [sIdx, hIdx, kIdx],
      });

      let wristScoreVal: number | null = null;
      let wristEval: { status: MetricStatus; score: number; feedback: string } = {
        status: 'tidak_terlihat',
        score: 0,
        feedback: 'Tampilkan kedua tangan ke kamera',
      };
      if (isVisible(wrist) && isVisible(shoulder) && isVisible(hip)) {
        const torsoLen = Math.max(0.08, Math.abs(hip.y - shoulder.y));
        const relPos = ((wrist.y - shoulder.y) / torsoLen) * 100;
        wristScoreVal = Math.round(relPos);
        wristEval = scoreRange(
          relPos,
          45,
          118,
          22,
          142,
          'Turunkan lengan sedikit di depan dada',
          'Angkat lengan sejajar pinggul–dada',
          'Tinggi pergelangan pas',
        );
      }
      metrics.push({
        id: 'wrist_height',
        label: 'Tinggi tangan',
        value: wristScoreVal,
        unit: '%',
        targetText: '45%–118%',
        ...wristEval,
      });
    }
  } else if (techniqueId === 'passing_atas') {
    const elbowAngle = jointAngleWith3DFallback(
      pose,
      worldPose,
      sIdx,
      eIdx,
      wIdx,
      aspectRatio,
      isFront,
    );
    const elbowEval = scoreRange(
      elbowAngle,
      72,
      130,
      54,
      150,
      'Buka sudut siku sedikit lebih lebar',
      'Tekuk siku membentuk mangkuk',
      'Sudut siku siap dorong',
    );
    metrics.push({
      id: 'elbow',
      label: 'Sudut siku',
      value: elbowAngle !== null ? Math.round(elbowAngle) : null,
      unit: '°',
      targetText: '72°–130°',
      ...elbowEval,
      angleTriplet: [sIdx, eIdx, wIdx],
    });

    const nose = pose[POSE_IDX.NOSE];
    let handHeightVal: number | null = null;
    let handEval: { status: MetricStatus; score: number; feedback: string } = {
      status: 'tidak_terlihat',
      score: 0,
      feedback: 'Pastikan wajah dan tangan terlihat',
    };
    if (isVisible(wrist) && isVisible(nose) && isVisible(shoulder)) {
      const refUnit = Math.max(0.06, Math.abs(shoulder.y - nose.y));
      const relAbove = ((nose.y - wrist.y) / refUnit) * 100;
      handHeightVal = Math.round(relAbove);
      handEval = scoreRange(
        relAbove,
        -10,
        115,
        -45,
        155,
        'Angkat kedua tangan ke atas dahi',
        'Turunkan tangan sedikit di depan dahi',
        'Posisi tangan di atas dahi',
      );
    }
    metrics.push({
      id: 'hand_above',
      label: 'Tangan vs dahi',
      value: handHeightVal,
      unit: '%',
      targetText: '≥ -10%',
      ...handEval,
    });

    const legsInFrameAtas =
      isInFrame(pose[hIdx], 0.55) &&
      isInFrame(pose[kIdx], 0.62) &&
      isInFrame(pose[aIdx], 0.68);
    if (legsInFrameAtas) {
      const kneeAngle = jointAngleWith3DFallback(
        pose,
        worldPose,
        hIdx,
        kIdx,
        aIdx,
        aspectRatio,
        isFront,
      );
      const kneeEval = scoreRange(
        kneeAngle,
        115,
        158,
        98,
        172,
        'Naikkan lutut sedikit',
        'Tekuk lutut sebagai pegas dorong',
        'Lutut siap mendorong bola',
      );
      metrics.push({
        id: 'knee',
        label: 'Tekukan lutut',
        value: kneeAngle !== null ? Math.round(kneeAngle) : null,
        unit: '°',
        targetText: '115°–158°',
        ...kneeEval,
        angleTriplet: [hIdx, kIdx, aIdx],
      });
    } else if (isFront && isVisible(wrL, 0.35) && isVisible(wrR, 0.35) && isVisible(shL) && isVisible(shR)) {
      const shW = Math.max(0.06, Math.abs(shR.x - shL.x) * aspectRatio);
      const diffPct = Math.round((Math.abs(wrL.y - wrR.y) / shW) * 100);
      const symEval = scoreRange(
        diffPct,
        0,
        18,
        0,
        32,
        'Sejajarkan tinggi kedua tangan',
        'Sejajarkan tinggi kedua tangan',
        'Kedua tangan seimbang',
      );
      metrics.push({
        id: 'hand_level',
        label: 'Sejajar tangan',
        value: diffPct,
        unit: '%',
        targetText: '≤ 18%',
        ...symEval,
      });
    }

    let tiltVal: number | null = null;
    let tiltEval: { status: MetricStatus; score: number; feedback: string } = {
      status: 'tidak_terlihat',
      score: 0,
      feedback: 'Tampilkan kedua bahu ke kamera',
    };
    if (isVisible(shL) && isVisible(shR)) {
      const dx = Math.abs(shR.x - shL.x) * aspectRatio;
      const dy = Math.abs(shR.y - shL.y);
      const deg = (Math.atan2(dy, Math.max(0.01, dx)) * 180) / Math.PI;
      tiltVal = Math.round(deg);
      tiltEval = scoreRange(
        deg,
        0,
        14,
        0,
        24,
        'Sejajarkan kedua bahu',
        'Sejajarkan kedua bahu',
        'Bahu sejajar seimbang',
      );
    }
    metrics.push({
      id: 'shoulder_level',
      label: 'Kemiringan bahu',
      value: tiltVal,
      unit: '°',
      targetText: '0°–14°',
      ...tiltEval,
    });
  } else if (techniqueId === 'servis_atas') {
    // Dominant overhead hitter arm = RIGHT (left hand tosses upward)
    const wrROk = isVisible(wrR, 0.3);
    const wrLOk = isVisible(wrL, 0.3);
    const useRightAsHit = wrROk || !wrLOk;
    const hitS = useRightAsHit ? POSE_IDX.RIGHT_SHOULDER : POSE_IDX.LEFT_SHOULDER;
    const hitE = useRightAsHit ? POSE_IDX.RIGHT_ELBOW : POSE_IDX.LEFT_ELBOW;
    const hitWIdx = useRightAsHit ? POSE_IDX.RIGHT_WRIST : POSE_IDX.LEFT_WRIST;
    const hitW = pose[hitWIdx];
    const supW = useRightAsHit ? wrL : wrR;

    const armAngle = jointAngleWith3DFallback(
      pose,
      worldPose,
      hitS,
      hitE,
      hitWIdx,
      aspectRatio,
      isFront,
    );
    const armEval = scoreRange(
      armAngle,
      118,
      180,
      90,
      185,
      'Angkat dan buka siku pemukul ke atas',
      'Luruskan sedikit lengan pemukul di atas',
      'Lengan pemukul siap pukul ideal',
    );
    metrics.push({
      id: 'arm_overhead',
      label: 'Siku pemukul',
      value: armAngle !== null ? Math.round(armAngle) : null,
      unit: '°',
      targetText: '118°–180°',
      ...armEval,
      angleTriplet: [hitS, hitE, hitWIdx],
    });

    // Overhead height of hitting wrist relative to shoulder (positive % = above shoulder)
    let hitHVal: number | null = null;
    let hitHEval: { status: MetricStatus; score: number; feedback: string } = {
      status: 'tidak_terlihat',
      score: 0,
      feedback: 'Angkat tangan pemukul di atas bahu',
    };
    if (isVisible(hitW, 0.3) && isVisible(shL) && isVisible(hipL)) {
      const midShY = (shL.y + (shR?.y ?? shL.y)) / 2;
      const midHipY = (hipL.y + (hipR?.y ?? hipL.y)) / 2;
      const torsoLen = Math.max(0.08, Math.abs(midHipY - midShY));
      hitHVal = Math.round(((midShY - hitW.y) / torsoLen) * 100);
      hitHEval = scoreRange(
        hitHVal,
        25,
        125,
        -5,
        150,
        'Angkat tangan kanan lebih tinggi di atas bahu',
        'Sedikit lebih tinggi di atas kepala',
        'Tinggi tangan pukul ideal',
      );
    }
    metrics.push({
      id: 'hit_height',
      label: 'Tinggi pukulan',
      value: hitHVal,
      unit: '%',
      targetText: '25%–125%',
      ...hitHEval,
    });

    // Toss hand height relative to shoulder
    let tossVal: number | null = null;
    let tossEval: { status: MetricStatus; score: number; feedback: string } = {
      status: 'tidak_terlihat',
      score: 0,
      feedback: 'Tampilkan tangan pelambung bola',
    };
    if (isVisible(supW, 0.32) && isVisible(shL) && isVisible(hipL)) {
      const midShY = (shL.y + (shR?.y ?? shL.y)) / 2;
      const midHipY = (hipL.y + (hipR?.y ?? hipL.y)) / 2;
      const torsoLen = Math.max(0.08, Math.abs(midHipY - midShY));
      tossVal = Math.round(((midShY - supW!.y) / torsoLen) * 100);
      tossEval = scoreRange(
        tossVal,
        -25,
        110,
        -60,
        135,
        'Angkat tangan kiri untuk melambungkan bola',
        'Lambungkan bola agak ke atas depan kepala',
        'Tangan pelambung siap baik',
      );
    }
    metrics.push({
      id: 'toss_hand',
      label: 'Tangan pelambung',
      value: tossVal,
      unit: '%',
      targetText: '-25%–110%',
      ...tossEval,
    });

    // Shoulder level balance (safe fallback for cropped webcam frames)
    let tiltVal: number | null = null;
    let tiltEval: { status: MetricStatus; score: number; feedback: string } = {
      status: 'tidak_terlihat',
      score: 0,
      feedback: 'Tampilkan kedua bahu ke kamera',
    };
    if (isVisible(shL) && isVisible(shR)) {
      const dx = Math.abs(shR.x - shL.x) * aspectRatio;
      const dy = Math.abs(shR.y - shL.y);
      tiltVal = Math.round((Math.atan2(dy, Math.max(0.01, dx)) * 180) / Math.PI);
      tiltEval = scoreRange(
        tiltVal,
        0,
        20,
        0,
        32,
        'Jaga bahu tetap seimbang saat servis',
        'Seimbangkan kedua bahu sedikit',
        'Keseimbangan bahu baik',
      );
    }
    metrics.push({
      id: 'shoulder_level',
      label: 'Kemiringan bahu',
      value: tiltVal,
      unit: '°',
      targetText: '0°–20°',
      ...tiltEval,
    });
  } else {
    // servis_bawah
    if (isFront) {
      // Default dominant hitting arm = RIGHT (left hand holds/supports the ball)
      const wrROk = isVisible(wrR, 0.32);
      const wrLOk = isVisible(wrL, 0.32);
      const useRightAsHit = wrROk || !wrLOk;
      const hitS = useRightAsHit ? POSE_IDX.RIGHT_SHOULDER : POSE_IDX.LEFT_SHOULDER;
      const hitE = useRightAsHit ? POSE_IDX.RIGHT_ELBOW : POSE_IDX.LEFT_ELBOW;
      const hitW = useRightAsHit ? POSE_IDX.RIGHT_WRIST : POSE_IDX.LEFT_WRIST;

      const armAngle = jointAngleWith3DFallback(
        pose,
        worldPose,
        hitS,
        hitE,
        hitW,
        aspectRatio,
        true,
      );
      const armEval = scoreRange(
        armAngle,
        142,
        180,
        122,
        185,
        'Luruskan lengan pemukul saat mengayun',
        'Lengan ayun lurus baik',
        'Lengan pemukul lurus ideal',
      );
      metrics.push({
        id: 'arm_swing',
        label: 'Lengan pemukul',
        value: armAngle !== null ? Math.round(armAngle) : null,
        unit: '°',
        targetText: '142°–180°',
        ...armEval,
        angleTriplet: [hitS, hitE, hitW],
      });

      // Support hand height relative to shoulder–hip
      const supW = useRightAsHit ? wrL : wrR;
      let supVal: number | null = null;
      let supEval: { status: MetricStatus; score: number; feedback: string } = {
        status: 'tidak_terlihat',
        score: 0,
        feedback: 'Tampilkan tangan penyangga bola',
      };
      if (isVisible(supW, 0.35) && isVisible(shL) && isVisible(hipL)) {
        const midShY = (shL.y + (shR?.y ?? shL.y)) / 2;
        const midHipY = (hipL.y + (hipR?.y ?? hipL.y)) / 2;
        const torsoLen = Math.max(0.08, Math.abs(midHipY - midShY));
        supVal = Math.round(((supW!.y - midShY) / torsoLen) * 100);
        supEval = scoreRange(
          supVal,
          35,
          105,
          15,
          132,
          'Turunkan tangan penyangga bola ke depan pinggang',
          'Angkat bola sejajar pinggang–dada',
          'Posisi tangan penyangga pas',
        );
      }
      metrics.push({
        id: 'support_hand',
        label: 'Tangan penyangga',
        value: supVal,
        unit: '%',
        targetText: '35%–105%',
        ...supEval,
      });

      // Gate lower-leg checks cleanly so cropped laptop frames never hallucinate knee/ankle angles
      const legsClearlyInFrame =
        isInFrame(pose[hIdx], 0.55) &&
        isInFrame(pose[kIdx], 0.62) &&
        isInFrame(pose[aIdx], 0.68);
      const kneeAngle = legsClearlyInFrame
        ? jointAngleWith3DFallback(
            pose,
            worldPose,
            hIdx,
            kIdx,
            aIdx,
            aspectRatio,
            true,
          )
        : null;
      if (legsClearlyInFrame && kneeAngle !== null) {
        const kneeEval = scoreRange(
          kneeAngle,
          118,
          162,
          100,
          175,
          'Angkat lutut tumpuan sedikit',
          'Tekuk lutut tumpuan agar stabil',
          'Lutut tumpuan stabil',
        );
        metrics.push({
          id: 'knee',
          label: 'Lutut tumpuan',
          value: Math.round(kneeAngle),
          unit: '°',
          targetText: '118°–162°',
          ...kneeEval,
          angleTriplet: [hIdx, kIdx, aIdx],
        });
      } else {
        let tiltVal: number | null = null;
        let tiltEval: { status: MetricStatus; score: number; feedback: string } = {
          status: 'tidak_terlihat',
          score: 0,
          feedback: 'Tampilkan kedua bahu ke kamera',
        };
        if (isVisible(shL) && isVisible(shR)) {
          const dx = Math.abs(shR.x - shL.x) * aspectRatio;
          const dy = Math.abs(shR.y - shL.y);
          tiltVal = Math.round((Math.atan2(dy, Math.max(0.01, dx)) * 180) / Math.PI);
          tiltEval = scoreRange(
            tiltVal,
            0,
            12,
            0,
            22,
            'Sejajarkan kedua bahu',
            'Sejajarkan kedua bahu',
            'Bahu sejajar seimbang',
          );
        }
        metrics.push({
          id: 'shoulder_level',
          label: 'Kesejajaran bahu',
          value: tiltVal,
          unit: '°',
          targetText: '0°–12°',
          ...tiltEval,
        });
      }

      if (isInFrame(ankL, 0.68) && isInFrame(ankR, 0.68) && isVisible(shL) && isVisible(shR)) {
        const shW = Math.max(0.06, Math.abs(shR.x - shL.x) * aspectRatio);
        const ankW = Math.abs(ankR.x - ankL.x) * aspectRatio;
        const stanceVal = Math.round((ankW / shW) * 100);
        const stanceEval = scoreRange(
          stanceVal,
          65,
          145,
          42,
          175,
          'Buka kuda-kuda kaki selebar bahu',
          'Rapatkan sedikit kuda-kuda kaki',
          'Kuda-kuda kaki seimbang',
        );
        metrics.push({
          id: 'stance',
          label: 'Lebar kaki',
          value: stanceVal,
          unit: '%',
          targetText: '65%–145%',
          ...stanceEval,
        });
      }
    } else {
      // Side view
      const kneeAngle = jointAngleWith3DFallback(
        pose,
        worldPose,
        hIdx,
        kIdx,
        aIdx,
        aspectRatio,
        false,
      );
      const kneeEval = scoreRange(
        kneeAngle,
        115,
        158,
        98,
        170,
        'Angkat lutut tumpuan sedikit',
        'Tekuk lutut tumpuan lebih stabil',
        'Lutut tumpuan stabil',
      );
      metrics.push({
        id: 'knee',
        label: 'Lutut tumpuan',
        value: kneeAngle !== null ? Math.round(kneeAngle) : null,
        unit: '°',
        targetText: '115°–158°',
        ...kneeEval,
        angleTriplet: [hIdx, kIdx, aIdx],
      });

      const armAngle = jointAngleWith3DFallback(
        pose,
        worldPose,
        sIdx,
        eIdx,
        wIdx,
        aspectRatio,
        false,
      );
      const armEval = scoreRange(
        armAngle,
        148,
        180,
        130,
        185,
        'Luruskan lengan pemukul saat mengayun',
        'Lengan ayun lurus baik',
        'Lengan ayun ideal',
      );
      metrics.push({
        id: 'arm_swing',
        label: 'Lengan ayun',
        value: armAngle !== null ? Math.round(armAngle) : null,
        unit: '°',
        targetText: '148°–180°',
        ...armEval,
        angleTriplet: [sIdx, eIdx, wIdx],
      });

      const torsoAngle = jointAngleWith3DFallback(
        pose,
        worldPose,
        sIdx,
        hIdx,
        kIdx,
        aspectRatio,
        false,
      );
      const torsoEval = scoreRange(
        torsoAngle,
        105,
        156,
        86,
        172,
        'Badan terlalu membungkuk',
        'Condongkan badan sedikit ke depan',
        'Kecondongan badan pas',
      );
      metrics.push({
        id: 'torso',
        label: 'Sudut badan',
        value: torsoAngle !== null ? Math.round(torsoAngle) : null,
        unit: '°',
        targetText: '105°–156°',
        ...torsoEval,
        angleTriplet: [sIdx, hIdx, kIdx],
      });

      let stanceVal: number | null = null;
      let stanceEval: { status: MetricStatus; score: number; feedback: string } = {
        status: 'tidak_terlihat',
        score: 0,
        feedback: 'Tampilkan kedua kaki sampai mata kaki',
      };
      if (isVisible(ankL) && isVisible(ankR) && isVisible(shoulder) && isVisible(hip)) {
        const torsoLen = Math.max(0.08, Math.abs(hip.y - shoulder.y));
        const stanceRatio = (Math.abs(ankL.x - ankR.x) * aspectRatio) / torsoLen;
        stanceVal = Math.round(stanceRatio * 100);
        stanceEval = scoreRange(
          stanceVal,
          40,
          130,
          22,
          160,
          'Buka langkah kaki depan-belakang',
          'Rapatkan sedikit langkah kaki',
          'Kuda-kuda kaki mantap',
        );
      }
      metrics.push({
        id: 'stance',
        label: 'Bukaan kaki',
        value: stanceVal,
        unit: '%',
        targetText: '40%–130%',
        ...stanceEval,
      });
    }
  }

  // Override metric targets dynamically when the teacher saved a custom photo/video reference pose
  if (referencePose && referencePose.metricTargets) {
    for (let i = 0; i < metrics.length; i++) {
      const m = metrics[i];
      const refVal = referencePose.metricTargets[m.id];
      if (refVal === undefined || m.value === null) continue;

      let idealMin: number;
      let idealMax: number;
      let nearMin: number;
      let nearMax: number;
      let targetText: string;

      if (m.id === 'shoulder_level') {
        idealMin = 0;
        idealMax = Math.max(8, refVal + 8);
        nearMin = 0;
        nearMax = Math.max(16, refVal + 16);
        targetText = `Acuan ≤ ${Math.round(idealMax)}°`;
      } else if (m.unit === '°') {
        idealMin = Math.max(0, refVal - 12);
        idealMax = Math.min(180, refVal + 12);
        nearMin = Math.max(0, refVal - 25);
        nearMax = Math.min(180, refVal + 25);
        targetText = `Acuan ${Math.round(refVal)}°`;
      } else {
        idealMin = refVal - 18;
        idealMax = refVal + 18;
        nearMin = refVal - 34;
        nearMax = refVal + 34;
        targetText = `Acuan ${Math.round(refVal)}%`;
      }

      const rescored = scoreRange(
        m.value,
        idealMin,
        idealMax,
        nearMin,
        nearMax,
        `Sesuaikan ${m.label.toLowerCase()} ke acuan (${Math.round(refVal)}${m.unit})`,
        `Sesuaikan ${m.label.toLowerCase()} ke acuan (${Math.round(refVal)}${m.unit})`,
        `${m.label} sesuai acuan`,
      );
      metrics[i] = { ...m, targetText, ...rescored };
    }
  }

  const visibleMetrics = metrics.filter((m) => m.status !== 'tidak_terlihat');
  const allMissing = visibleMetrics.length === 0;
  const overallScore = allMissing
    ? 0
    : Math.round(visibleMetrics.reduce((sum, m) => sum + m.score, 0) / visibleMetrics.length);
  const status = overallStatusFromScore(overallScore, allMissing);

  const priorityIssue =
    visibleMetrics
      .filter((m) => m.status === 'koreksi')
      .sort((a, b) => a.score - b.score)[0] ??
    visibleMetrics
      .filter((m) => m.status === 'hampir')
      .sort((a, b) => a.score - b.score)[0];

  let primaryFeedback = 'Posisikan tubuh di dalam bingkai kamera';
  if (!allMissing) {
    if (status === 'ideal') {
      primaryFeedback = 'Postur ideal, pertahankan!';
    } else if (priorityIssue) {
      primaryFeedback = priorityIssue.feedback;
    }
  }

  return {
    techniqueId,
    activeSide: side,
    overallScore,
    status,
    metrics,
    primaryFeedback,
    allVisible: visibleMetrics.length === metrics.length,
  };
}

/**
 * Generates synthetic volleyball poses (both FRONT view default and SIDE view optional)
 * for Demo / Simulasi mode.
 */
export function buildDemoPose(
  techniqueId: TechniqueId,
  quality: number,
  phaseSec: number,
  viewAngle: ViewAngle = 'depan',
): PosePoint[] {
  const breathe = Math.sin(phaseSec * 2.1) * 0.006;
  const q = Math.max(0, Math.min(1, quality));
  const lerp = (a: number, b: number) => a + (b - a) * q;

  const pts: PosePoint[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0.1,
  }));
  const set = (idx: number, x: number, y: number, visibility = 0.98) => {
    pts[idx] = { x, y, visibility };
  };

  if (viewAngle === 'depan') {
    if (techniqueId === 'passing_bawah') {
      const shY = lerp(0.30, 0.34) + breathe;
      const hipY = lerp(0.51, 0.56) + breathe;
      const elbowSpread = lerp(0.145, 0.068);
      const wristSpread = lerp(0.135, 0.015);
      const wristY = lerp(0.38, 0.52) + breathe;
      const elbowY = lerp(0.42, 0.44) + breathe;
      const kneeSpread = lerp(0.055, 0.095);
      const kneeY = lerp(0.71, 0.72);
      const tilt = lerp(0.025, 0);

      set(POSE_IDX.NOSE, 0.5, lerp(0.21, 0.25) + breathe);
      set(POSE_IDX.LEFT_SHOULDER, 0.42, shY - tilt);
      set(POSE_IDX.RIGHT_SHOULDER, 0.58, shY + tilt);
      set(POSE_IDX.LEFT_ELBOW, 0.5 - elbowSpread, elbowY - tilt);
      set(POSE_IDX.RIGHT_ELBOW, 0.5 + elbowSpread, elbowY + tilt);
      set(POSE_IDX.LEFT_WRIST, 0.5 - wristSpread, wristY);
      set(POSE_IDX.RIGHT_WRIST, 0.5 + wristSpread, wristY);
      set(POSE_IDX.LEFT_HIP, 0.44, hipY);
      set(POSE_IDX.RIGHT_HIP, 0.56, hipY);
      set(POSE_IDX.LEFT_KNEE, 0.5 - kneeSpread, kneeY);
      set(POSE_IDX.RIGHT_KNEE, 0.5 + kneeSpread, kneeY);
      set(POSE_IDX.LEFT_ANKLE, 0.405, 0.89);
      set(POSE_IDX.RIGHT_ANKLE, 0.595, 0.89);
      set(POSE_IDX.LEFT_FOOT_INDEX, 0.385, 0.915);
      set(POSE_IDX.RIGHT_FOOT_INDEX, 0.615, 0.915);
      return pts;
    }

    if (techniqueId === 'passing_atas') {
      const tilt = lerp(0.055, 0.0);
      const hipY = lerp(0.51, 0.56) + breathe;
      const kneeSpread = lerp(0.055, 0.085);
      const wristY = lerp(0.36, 0.16) + breathe;
      const elbowY = lerp(0.41, 0.27) + breathe;
      const elbowSpread = lerp(0.11, 0.145);

      set(POSE_IDX.NOSE, 0.5, lerp(0.24, 0.26) + breathe);
      set(POSE_IDX.LEFT_SHOULDER, 0.43, lerp(0.33, 0.36) - tilt + breathe);
      set(POSE_IDX.RIGHT_SHOULDER, 0.57, lerp(0.33, 0.36) + tilt + breathe);
      set(POSE_IDX.LEFT_ELBOW, 0.5 - elbowSpread, elbowY - tilt * 0.5);
      set(POSE_IDX.RIGHT_ELBOW, 0.5 + elbowSpread, elbowY + tilt * 0.5);
      set(POSE_IDX.LEFT_WRIST, 0.46, wristY);
      set(POSE_IDX.RIGHT_WRIST, 0.54, wristY);
      set(POSE_IDX.LEFT_HIP, 0.45, hipY);
      set(POSE_IDX.RIGHT_HIP, 0.55, hipY);
      set(POSE_IDX.LEFT_KNEE, 0.5 - kneeSpread, lerp(0.71, 0.72));
      set(POSE_IDX.RIGHT_KNEE, 0.5 + kneeSpread, lerp(0.71, 0.72));
      set(POSE_IDX.LEFT_ANKLE, 0.43, 0.89);
      set(POSE_IDX.RIGHT_ANKLE, 0.57, 0.89);
      set(POSE_IDX.LEFT_FOOT_INDEX, 0.41, 0.91);
      set(POSE_IDX.RIGHT_FOOT_INDEX, 0.59, 0.91);
      return pts;
    }

    if (techniqueId === 'servis_atas') {
      const swing = Math.sin(phaseSec * 2.0) * 0.025;
      const shY = lerp(0.32, 0.36) + breathe;
      const hipY = lerp(0.52, 0.57) + breathe;
      const ankSpread = lerp(0.04, 0.09);

      set(POSE_IDX.NOSE, 0.5, lerp(0.23, 0.26) + breathe);
      set(POSE_IDX.LEFT_SHOULDER, 0.425, shY);
      set(POSE_IDX.RIGHT_SHOULDER, 0.575, shY - 0.01);
      // Left toss hand reaching upward
      set(POSE_IDX.LEFT_ELBOW, 0.40, lerp(0.36, 0.28) + breathe);
      set(POSE_IDX.LEFT_WRIST, 0.43, lerp(0.35, 0.16) + breathe);
      // Right hitting hand high overhead ready to strike
      set(POSE_IDX.RIGHT_ELBOW, 0.60, lerp(0.39, 0.23) + breathe);
      set(POSE_IDX.RIGHT_WRIST, 0.58 + swing, lerp(0.38, 0.12) + breathe);
      set(POSE_IDX.LEFT_HIP, 0.445, hipY);
      set(POSE_IDX.RIGHT_HIP, 0.555, hipY);
      set(POSE_IDX.LEFT_KNEE, 0.42, 0.72);
      set(POSE_IDX.RIGHT_KNEE, 0.58, 0.72);
      set(POSE_IDX.LEFT_ANKLE, 0.5 - ankSpread, 0.89);
      set(POSE_IDX.RIGHT_ANKLE, 0.5 + ankSpread, 0.89);
      set(POSE_IDX.LEFT_FOOT_INDEX, 0.5 - ankSpread - 0.02, 0.915);
      set(POSE_IDX.RIGHT_FOOT_INDEX, 0.5 + ankSpread + 0.02, 0.915);
      return pts;
    }

    // servis_bawah front view
    const swing = Math.sin(phaseSec * 1.8) * 0.015;
    const shY = lerp(0.31, 0.35) + breathe;
    const hipY = lerp(0.51, 0.55) + breathe;
    const ankSpread = lerp(0.035, 0.088);

    set(POSE_IDX.NOSE, 0.5, lerp(0.22, 0.25) + breathe);
    set(POSE_IDX.LEFT_SHOULDER, 0.425, shY);
    set(POSE_IDX.RIGHT_SHOULDER, 0.575, shY);
    // Support arm (left) holding ball forward-center
    set(POSE_IDX.LEFT_ELBOW, 0.41, lerp(0.38, 0.44) + breathe);
    set(POSE_IDX.LEFT_WRIST, 0.46, lerp(0.34, 0.49) + breathe);
    // Hitting arm (right) swinging low-straight
    set(POSE_IDX.RIGHT_ELBOW, lerp(0.66, 0.605), 0.47 + breathe);
    set(POSE_IDX.RIGHT_WRIST, lerp(0.58, 0.635) + swing, lerp(0.45, 0.60) + breathe);
    set(POSE_IDX.LEFT_HIP, 0.445, hipY);
    set(POSE_IDX.RIGHT_HIP, 0.555, hipY);
    set(POSE_IDX.LEFT_KNEE, 0.42, 0.72);
    set(POSE_IDX.RIGHT_KNEE, 0.58, 0.72);
    set(POSE_IDX.LEFT_ANKLE, 0.5 - ankSpread, 0.89);
    set(POSE_IDX.RIGHT_ANKLE, 0.5 + ankSpread, 0.89);
    set(POSE_IDX.LEFT_FOOT_INDEX, 0.5 - ankSpread - 0.02, 0.915);
    set(POSE_IDX.RIGHT_FOOT_INDEX, 0.5 + ankSpread + 0.02, 0.915);
    return pts;
  }

  // Optional SIDE view demo poses
  if (techniqueId === 'passing_bawah') {
    const hipX = 0.44;
    const hipY = lerp(0.51, 0.56) + breathe;
    const shoulderX = lerp(0.45, 0.51);
    const shoulderY = lerp(0.31, 0.37) + breathe;
    const elbowX = lerp(0.55, 0.61);
    const elbowY = lerp(0.42, 0.46) + breathe;
    const wristX = lerp(0.60, 0.71);
    const wristY = lerp(0.35, 0.55) + breathe;
    const kneeX = lerp(0.45, 0.51);
    const kneeY = lerp(0.71, 0.72);
    const ankleX = 0.45;
    const ankleY = 0.89;

    set(POSE_IDX.NOSE, shoulderX + 0.03, shoulderY - 0.11);
    set(POSE_IDX.LEFT_SHOULDER, shoulderX - 0.015, shoulderY - 0.005);
    set(POSE_IDX.RIGHT_SHOULDER, shoulderX + 0.015, shoulderY + 0.005);
    set(POSE_IDX.LEFT_ELBOW, elbowX - 0.015, elbowY - 0.005);
    set(POSE_IDX.RIGHT_ELBOW, elbowX + 0.015, elbowY + 0.005);
    set(POSE_IDX.LEFT_WRIST, wristX - 0.01, wristY - 0.004);
    set(POSE_IDX.RIGHT_WRIST, wristX + 0.01, wristY + 0.004);
    set(POSE_IDX.LEFT_HIP, hipX - 0.01, hipY);
    set(POSE_IDX.RIGHT_HIP, hipX + 0.01, hipY + 0.006);
    set(POSE_IDX.LEFT_KNEE, kneeX - 0.01, kneeY);
    set(POSE_IDX.RIGHT_KNEE, kneeX + 0.01, kneeY + 0.006);
    set(POSE_IDX.LEFT_ANKLE, ankleX - 0.015, ankleY);
    set(POSE_IDX.RIGHT_ANKLE, ankleX + 0.015, ankleY);
    set(POSE_IDX.LEFT_FOOT_INDEX, ankleX + 0.035, ankleY + 0.015);
    set(POSE_IDX.RIGHT_FOOT_INDEX, ankleX + 0.055, ankleY + 0.015);
  } else if (techniqueId === 'passing_atas') {
    const hipX = 0.47;
    const hipY = lerp(0.51, 0.56) + breathe;
    const shoulderX = lerp(0.46, 0.50);
    const shoulderY = lerp(0.32, 0.36) + breathe;
    set(POSE_IDX.NOSE, shoulderX + 0.025, shoulderY - 0.1);
    set(POSE_IDX.LEFT_SHOULDER, shoulderX - 0.01, shoulderY);
    set(POSE_IDX.RIGHT_SHOULDER, shoulderX + 0.01, shoulderY);
    set(POSE_IDX.LEFT_ELBOW, shoulderX + 0.06, lerp(0.37, 0.27) + breathe);
    set(POSE_IDX.RIGHT_ELBOW, shoulderX + 0.07, lerp(0.37, 0.27) + breathe);
    set(POSE_IDX.LEFT_WRIST, shoulderX + 0.04, lerp(0.36, 0.17) + breathe);
    set(POSE_IDX.RIGHT_WRIST, shoulderX + 0.05, lerp(0.36, 0.17) + breathe);
    set(POSE_IDX.LEFT_HIP, hipX - 0.01, hipY);
    set(POSE_IDX.RIGHT_HIP, hipX + 0.01, hipY);
    set(POSE_IDX.LEFT_KNEE, lerp(0.48, 0.52), 0.72);
    set(POSE_IDX.RIGHT_KNEE, lerp(0.49, 0.53), 0.72);
    set(POSE_IDX.LEFT_ANKLE, 0.46, 0.89);
    set(POSE_IDX.RIGHT_ANKLE, 0.48, 0.89);
    set(POSE_IDX.LEFT_FOOT_INDEX, 0.51, 0.91);
    set(POSE_IDX.RIGHT_FOOT_INDEX, 0.53, 0.91);
  } else if (techniqueId === 'servis_atas') {
    const hipX = 0.46;
    const hipY = lerp(0.52, 0.56) + breathe;
    const shoulderX = lerp(0.45, 0.49);
    const shoulderY = lerp(0.33, 0.36) + breathe;
    const swing = Math.sin(phaseSec * 1.9) * 0.035;

    set(POSE_IDX.NOSE, shoulderX + 0.025, shoulderY - 0.10);
    set(POSE_IDX.LEFT_SHOULDER, shoulderX - 0.015, shoulderY);
    set(POSE_IDX.RIGHT_SHOULDER, shoulderX + 0.015, shoulderY - 0.01);
    set(POSE_IDX.LEFT_ELBOW, shoulderX + 0.08, lerp(0.36, 0.25) + breathe);
    set(POSE_IDX.LEFT_WRIST, shoulderX + 0.12, lerp(0.34, 0.14) + breathe);
    set(POSE_IDX.RIGHT_ELBOW, shoulderX - 0.01, lerp(0.38, 0.22) + breathe);
    set(POSE_IDX.RIGHT_WRIST, shoulderX + 0.03 + swing, lerp(0.36, 0.11) + breathe);
    set(POSE_IDX.LEFT_HIP, hipX - 0.01, hipY);
    set(POSE_IDX.RIGHT_HIP, hipX + 0.01, hipY);
    set(POSE_IDX.LEFT_KNEE, lerp(0.48, 0.54), 0.72);
    set(POSE_IDX.RIGHT_KNEE, lerp(0.45, 0.41), 0.73);
    set(POSE_IDX.LEFT_ANKLE, lerp(0.48, 0.56), 0.89);
    set(POSE_IDX.RIGHT_ANKLE, lerp(0.43, 0.36), 0.89);
    set(POSE_IDX.LEFT_FOOT_INDEX, lerp(0.52, 0.61), 0.91);
    set(POSE_IDX.RIGHT_FOOT_INDEX, lerp(0.47, 0.41), 0.91);
  } else {
    const hipX = 0.46;
    const hipY = lerp(0.51, 0.55) + breathe;
    const shoulderX = lerp(0.44, 0.51);
    const shoulderY = lerp(0.32, 0.36) + breathe;
    const swing = Math.sin(phaseSec * 1.6) * 0.04;
    const elbowX = lerp(0.41, 0.44) + swing * 0.5;
    const elbowY = lerp(0.45, 0.49) + breathe;
    const wristX = lerp(0.48, 0.41) + swing;
    const wristY = lerp(0.41, 0.62) + breathe;

    set(POSE_IDX.NOSE, shoulderX + 0.03, shoulderY - 0.11);
    set(POSE_IDX.LEFT_SHOULDER, shoulderX - 0.015, shoulderY - 0.005);
    set(POSE_IDX.RIGHT_SHOULDER, shoulderX + 0.015, shoulderY + 0.005);
    set(POSE_IDX.RIGHT_ELBOW, elbowX, elbowY);
    set(POSE_IDX.RIGHT_WRIST, wristX, wristY);
    set(POSE_IDX.LEFT_ELBOW, shoulderX + 0.07, shoulderY + 0.1);
    set(POSE_IDX.LEFT_WRIST, shoulderX + 0.15, shoulderY + 0.12);
    set(POSE_IDX.LEFT_HIP, hipX - 0.01, hipY);
    set(POSE_IDX.RIGHT_HIP, hipX + 0.01, hipY);
    set(POSE_IDX.LEFT_KNEE, lerp(0.48, 0.55), 0.72);
    set(POSE_IDX.RIGHT_KNEE, lerp(0.45, 0.40), 0.73);
    set(POSE_IDX.LEFT_ANKLE, lerp(0.48, 0.56), 0.89);
    set(POSE_IDX.RIGHT_ANKLE, lerp(0.43, 0.34), 0.89);
    set(POSE_IDX.LEFT_FOOT_INDEX, lerp(0.52, 0.61), 0.91);
    set(POSE_IDX.RIGHT_FOOT_INDEX, lerp(0.47, 0.39), 0.91);
  }

  return pts;
}
