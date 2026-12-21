export type SoccerFormat = '5v5' | '7v7' | '11v11';
export type SoccerPitchSize = 'mini' | 'standar';
export type SoccerDrillId =
  | 'umpan_dalam'
  | 'segitiga'
  | 'dribble_shoot'
  | 'crossing_sundul'
  | 'lemparan_dalam'
  | 'tendangan_sudut'
  | 'tiki_taka';
export type SoccerRoleCode = 'GK' | 'CB' | 'FB' | 'CM' | 'WG' | 'ST';
export type SoccerTeamSide = 'biru' | 'oranye';

export interface SoccerRoleMeta {
  code: SoccerRoleCode;
  label: string;
  desc: string;
  duties: string[];
  ruleNote: string;
  zoneTip: string;
}

export const SOCCER_ROLES: SoccerRoleMeta[] = [
  {
    code: 'GK',
    label: 'Kiper',
    desc: 'Penjaga gawang dan pengatur lini belakang.',
    duties: [
      'Menjaga gawang dari tembakan lawan.',
      'Menangkap atau menepis bola dengan tangan di dalam kotak penalti.',
      'Memulai serangan dengan lemparan atau tendangan terarah.',
    ],
    ruleNote: 'Hanya boleh memegang bola di dalam kotak penalti tim sendiri.',
    zoneTip: 'Berdiri di depan garis gawang mengikuti sudut bola.',
  },
  {
    code: 'CB',
    label: 'Bek Tengah',
    desc: 'Benteng pertahanan utama di depan kiper.',
    duties: [
      'Menghalau serangan dan umpan terobosan lawan.',
      'Menjaga striker lawan agar tidak bebas menembak.',
      'Memulai distribusi bola pendek ke gelandang.',
    ],
    ruleNote: 'Hindari menjegal kaki lawan dari belakang (pelanggaran).',
    zoneTip: 'Jaga jarak rapat namun sejajar agar lawan tidak lolos offside.',
  },
  {
    code: 'FB',
    label: 'Bek Sayap',
    desc: 'Menjaga sisi luar lapangan sekaligus membantu serangan.',
    duties: [
      'Menutup pergerakan pemain sayap lawan.',
      'Melakukan lemparan ke dalam (throw-in) saat bola keluar sisi tepi.',
      'Kembali bertahan cepat saat kehilangan bola.',
    ],
    ruleNote: 'Throw-in dilakukan dengan dua tangan dari belakang atas kepala, kedua kaki menapak.',
    zoneTip: 'Aktif naik-turun di koridor kanan atau kiri garis tepi.',
  },
  {
    code: 'CM',
    label: 'Gelandang',
    desc: 'Pengatur tempo dan penghubung lini belakang dengan depan.',
    duties: [
      'Menerima dan mengalirkan passing kaki dalam dengan akurat.',
      'Membuka ruang segitiga agar teman selalu punya opsi oper.',
      'Membantu memutus serangan balik lawan di tengah.',
    ],
    ruleNote: 'Jangan menahan bola terlalu lama saat dijaga ketat.',
    zoneTip: 'Bergerak aktif di sekitar lingkaran tengah dan area antar lini.',
  },
  {
    code: 'WG',
    label: 'Sayap',
    desc: 'Pemberi umpan silang (crossing), corner kick, dan tusukan sisi luar.',
    duties: [
      'Menggiring bola cepat melewati garis tepi lawan.',
      'Mengirim tendangan sudut (corner kick) melengkung ke kotak penalti.',
      'Membuka lebar formasi agar pertahanan lawan renggang.',
    ],
    ruleNote: 'Saat corner kick, pemain lawan harus berjarak minimal 9,15 m (Standar) atau 5 m (Mini).',
    zoneTip: 'Posisikan badan dekat garis samping atau sudut untuk sudut crossing ideal.',
  },
  {
    code: 'ST',
    label: 'Penyerang',
    desc: 'Penyelesaian akhir ke gawang melalui tendangan maupun sundulan.',
    duties: [
      'Mencari ruang kosong di kotak penalti lawan.',
      'Menyambut umpan silang dan corner kick dengan sundulan dahi terarah.',
      'Menekan bek lawan saat bola dikuasai tim lawan.',
    ],
    ruleNote: 'Offside terjadi jika berada di belakang bek lawan sebelum bola dioper.',
    zoneTip: 'Bersiap di depan gawang sekitar titik penalti atau tiang jauh.',
  },
];

export const ROLE_MAP = Object.fromEntries(SOCCER_ROLES.map((r) => [r.code, r])) as Record<
  SoccerRoleCode,
  SoccerRoleMeta
>;

/** Scaled 3D world geometry dimensions (proportioned smoothly for classroom TV & laptop viewports) */
export interface SoccerWorldDims {
  length: number;
  halfLength: number;
  width: number;
  halfWidth: number;
  penaltyDepth: number;
  penaltyWidth: number;
  goalBoxDepth: number;
  goalBoxWidth: number;
  penaltySpotDist: number;
  centerRadius: number;
  goalWidth: number;
  goalHeight: number;
  goalDepth: number;
  cornerRadius: number;
  ballRadius: number;
}

export interface SoccerPitchSpec {
  id: SoccerPitchSize;
  label: string;
  shortLabel: string;
  summary: string;
  lengthLabel: string;
  widthLabel: string;
  penaltyBoxLabel: string;
  goalBoxLabel: string;
  penaltySpotLabel: string;
  goalWidthLabel: string;
  goalHeightLabel: string;
  goalSummaryLabel: string;
  centerCircleLabel: string;
  cornerLabel: string;
  world: SoccerWorldDims;
}

export const PITCH_SPECS: Record<SoccerPitchSize, SoccerPitchSpec> = {
  mini: {
    id: 'mini',
    label: 'Sepak Bola Mini',
    shortLabel: 'Mini',
    summary: '40 × 24 m · Gawang 4 × 2 m · Penalti 7 m',
    lengthLabel: 'Panjang: 40 m',
    widthLabel: 'Lebar: 24 m',
    penaltyBoxLabel: 'Kotak Penalti: 8 × 14 m',
    goalBoxLabel: 'Area Kiper: 4 × 8 m',
    penaltySpotLabel: 'Titik Penalti: 7 m',
    goalWidthLabel: 'Lebar Gawang: 4 m',
    goalHeightLabel: 'Tinggi: 2 m',
    goalSummaryLabel: 'Gawang: 4 × 2 m',
    centerCircleLabel: 'Lingk. Tengah: R 4 m (Ø 8 m)',
    cornerLabel: 'Busur Sudut: R 0,75 m',
    world: {
      length: 28,
      halfLength: 14,
      width: 17.5,
      halfWidth: 8.75,
      penaltyDepth: 4.9,
      penaltyWidth: 10.2,
      goalBoxDepth: 2.3,
      goalBoxWidth: 5.8,
      penaltySpotDist: 3.6,
      centerRadius: 2.8,
      goalWidth: 4.2,
      goalHeight: 1.92,
      goalDepth: 1.55,
      cornerRadius: 0.72,
      ballRadius: 0.28,
    },
  },
  standar: {
    id: 'standar',
    label: 'Lapangan Standar FIFA',
    shortLabel: 'Standar',
    summary: '105 × 68 m · Gawang 7,32 × 2,44 m · Penalti 11 m',
    lengthLabel: 'Panjang: 105 m',
    widthLabel: 'Lebar: 68 m',
    penaltyBoxLabel: 'Kotak Penalti: 16,5 × 40,3 m',
    goalBoxLabel: 'Area Gawang: 5,5 × 18,3 m',
    penaltySpotLabel: 'Titik Penalti: 11 m',
    goalWidthLabel: 'Lebar Gawang: 7,32 m',
    goalHeightLabel: 'Tinggi: 2,44 m',
    goalSummaryLabel: 'Gawang: 7,32 × 2,44 m',
    centerCircleLabel: 'Lingk. Tengah: R 9,15 m (Ø 18,3 m)',
    cornerLabel: 'Busur Sudut: R 1 m',
    world: {
      length: 34,
      halfLength: 17,
      width: 22,
      halfWidth: 11,
      penaltyDepth: 5.4,
      penaltyWidth: 12.6,
      goalBoxDepth: 2.0,
      goalBoxWidth: 6.2,
      penaltySpotDist: 3.85,
      centerRadius: 3.3,
      goalWidth: 5.4,
      goalHeight: 2.22,
      goalDepth: 1.85,
      cornerRadius: 0.9,
      ballRadius: 0.29,
    },
  },
};

// Backwards-compatible default reference (Standar)
export const PITCH_DIMENSIONS = PITCH_SPECS.standar.world;

export interface SoccerFormatMeta {
  label: string;
  defaultPitch: SoccerPitchSize;
  total: string;
}

export const FORMAT_META: Record<SoccerFormat, SoccerFormatMeta> = {
  '5v5': {
    label: '5v5 Mini/SD',
    defaultPitch: 'mini',
    total: '10 pemain',
  },
  '7v7': {
    label: '7v7 Sekolah',
    defaultPitch: 'mini',
    total: '14 pemain',
  },
  '11v11': {
    label: '11v11 Standar',
    defaultPitch: 'standar',
    total: '22 pemain',
  },
};

export interface SoccerDrillMeta {
  id: SoccerDrillId;
  label: string;
  shortLabel: string;
  tempo: string;
  desc: string;
}

export const SOCCER_DRILLS: SoccerDrillMeta[] = [
  {
    id: 'umpan_dalam',
    label: 'Passing Kaki Dalam',
    shortLabel: 'Umpan Dalam',
    tempo: 'Dasar · Akurasi',
    desc: 'Bola digulirkan datar menggunakan sisi dalam kaki sambil lawan aktif menekan jalur umpan.',
  },
  {
    id: 'segitiga',
    label: 'Passing Segitiga',
    shortLabel: 'Segitiga',
    tempo: 'Menengah · Gerak',
    desc: 'Oper lalu segera berlari membuka sudut segitiga sementara bek lawan membayangi.',
  },
  {
    id: 'dribble_shoot',
    label: 'Dribble & Shoot',
    shortLabel: 'Shoot',
    tempo: 'Menyerang · Gol',
    desc: 'Penyerang menggiring melewati tekanan bek lalu menembak keras sementara kiper terbang menepis.',
  },
  {
    id: 'crossing_sundul',
    label: 'Crossing & Sundulan',
    shortLabel: 'Crossing',
    tempo: 'Umpan Udara',
    desc: 'Sayap menyisir sisi tepi dan melepas umpan silang melengkung untuk duel sundulan di depan gawang.',
  },
  {
    id: 'lemparan_dalam',
    label: 'Lemparan Ke Dalam (Throw-In)',
    shortLabel: 'Throw-In',
    tempo: 'Bola Mati · Sisi Tepi',
    desc: 'Lemparan dua tangan dari belakang kepala dengan kedua kaki menapak di luar garis tepi.',
  },
  {
    id: 'tendangan_sudut',
    label: 'Tendangan Sudut (Corner Kick)',
    shortLabel: 'Corner',
    tempo: 'Bola Mati · Garis Pojok',
    desc: 'Crossing melengkung dari garis pojok lapangan ke kotak penalti lalu duel sundulan ke gawang.',
  },
  {
    id: 'tiki_taka',
    label: 'Tiki-Taka',
    shortLabel: 'Tiki-Taka',
    tempo: 'Cepat · 5 Sentuhan',
    desc: 'Kombinasi satu sentuhan cepat membelah pergerakan pertahanan lawan hingga gol.',
  },
];

export interface SoccerPlayerData {
  id: string;
  team: SoccerTeamSide;
  number: number;
  roleCode: SoccerRoleCode;
  customName: string;
  x: number;
  z: number;
}

export function getSoccerPlayerCaption(player: SoccerPlayerData): string {
  const name = player.customName.trim();
  const roleLabel = ROLE_MAP[player.roleCode]?.label ?? player.roleCode;
  if (name) return `${name} (#${player.number} ${roleLabel})`;
  return `#${player.number} ${roleLabel}`;
}

export function buildSoccerFormation(
  format: SoccerFormat,
  pitchSize: SoccerPitchSize = FORMAT_META[format].defaultPitch,
): SoccerPlayerData[] {
  const dims = PITCH_SPECS[pitchSize].world;
  const sxScale = dims.halfLength / 17;
  const szScale = dims.halfWidth / 11;

  const mk = (
    team: SoccerTeamSide,
    number: number,
    roleCode: SoccerRoleCode,
    normX: number,
    normZ: number,
  ): SoccerPlayerData => {
    const x = Number(((team === 'biru' ? normX : -normX) * sxScale).toFixed(2));
    const z = Number(((team === 'biru' ? normZ : -normZ) * szScale).toFixed(2));
    return {
      id: `${team}-${number}`,
      team,
      number,
      roleCode,
      customName: '',
      x,
      z,
    };
  };

  const biruSpecs: Array<[number, SoccerRoleCode, number, number]> =
    format === '5v5'
      ? [
          [1, 'GK', -15.6, 0],
          [2, 'CB', -10.4, -4.0],
          [3, 'CB', -10.4, 4.0],
          [7, 'CM', -4.8, 0],
          [9, 'ST', -1.8, -1.6],
        ]
      : format === '7v7'
        ? [
            [1, 'GK', -15.8, 0],
            [2, 'FB', -11.0, -6.0],
            [4, 'CB', -11.8, 0],
            [3, 'FB', -11.0, 6.0],
            [8, 'CM', -6.0, -2.4],
            [7, 'WG', -3.6, 6.2],
            [9, 'ST', -2.0, -0.8],
          ]
        : [
            [1, 'GK', -16.0, 0],
            [2, 'FB', -11.8, -8.0],
            [4, 'CB', -12.4, -2.8],
            [5, 'CB', -12.4, 2.8],
            [3, 'FB', -11.8, 8.0],
            [6, 'CM', -7.8, -3.8],
            [8, 'CM', -7.8, 3.8],
            [10, 'CM', -4.2, 0],
            [7, 'WG', -2.4, -7.8],
            [11, 'WG', -2.4, 7.8],
            [9, 'ST', -1.7, 0],
          ];

  const out: SoccerPlayerData[] = [];
  for (const [num, role, x, z] of biruSpecs) out.push(mk('biru', num, role, x, z));
  for (const [num, role, x, z] of biruSpecs) out.push(mk('oranye', num, role, x, z));
  return out;
}
