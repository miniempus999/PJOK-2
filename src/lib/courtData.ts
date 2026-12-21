export type TeamFormat = '6v6' | '4v4' | '2v2';
export type NetCategory = 'putra' | 'putri' | 'sd_putra' | 'sd_putri';
export type TeamSide = 'biru' | 'oranye';
export type PlayerRoleCode = 'S' | 'OH' | 'OP' | 'MB' | 'L' | 'SV' | 'AR';
export type RallyMode = 'reli' | 'servis' | 'passing' | 'smash' | 'tipuan' | 'block';
export type ServeTechniqueId = 'bawah' | 'atas' | 'jump_float' | 'jump_serve';
export type PassingTechniqueId = 'bawah' | 'atas' | 'dig' | 'bola_jauh';
export type SpikeTechniqueId =
  | 'open'
  | 'quick'
  | 'semi'
  | 'back_attack'
  | 'slide'
  | 'cross_court'
  | 'roll_shot'
  | 'tip';
export type FeintTechniqueId =
  | 'tip_dink'
  | 'setter_dump'
  | 'fake_quick'
  | 'fake_front_pipe'
  | 'fake_slide';

export interface TechniqueMeta<T extends string = string> {
  id: T;
  label: string;
  shortLabel: string;
  tempo: string;
  desc: string;
  cue: string;
}

export type SpikeTechniqueMeta = TechniqueMeta<SpikeTechniqueId>;

export const SERVE_TECHNIQUES: Array<TechniqueMeta<ServeTechniqueId>> = [
  {
    id: 'bawah',
    label: 'Servis Bawah',
    shortLabel: 'Bawah',
    tempo: 'Dasar / Lambung',
    desc: 'Bola dipegang setinggi pinggang, dilempar rendah lalu dipukul dari bawah dengan ayunan lengan lurus melewati net dengan lintasan melambung aman.',
    cue: 'Cocok untuk pemula & kelas SD/SMP — arahkan bola ke zona kosong.',
  },
  {
    id: 'atas',
    label: 'Servis Atas',
    shortLabel: 'Atas',
    tempo: 'Datar Cepat',
    desc: 'Bola dilambungkan di atas bahu pemukul, badan melenting sedikit lalu telapak tangan memukul tengah bola lurus menembus net.',
    cue: 'Pandangan fokus ke bola, perkenaan di bagian tengah-belakang bola.',
  },
  {
    id: 'jump_float',
    label: 'Jump Float Serve',
    shortLabel: 'Jump Float',
    tempo: 'Mengambang',
    desc: 'Lompatan ringan ke depan dengan pukulan tanpa putaran (float). Bola meluncur lurus lalu goyang/turun mendadak sehingga sulit di-passing.',
    cue: 'Pergelangan tangan dikunci kaku saat menyentuh tengah bola.',
  },
  {
    id: 'jump_serve',
    label: 'Jump Serve (Topspin)',
    shortLabel: 'Jump Serve',
    tempo: 'Serang Tajam',
    desc: 'Lemparan tinggi ke depan, ancang-ancang lari & lompatan tinggi layaknya smash. Bola meluncur lurus kencang menukik tajam ke lapangan lawan.',
    cue: 'Pukulan agresif dari atas dengan lecutan pergelangan ke depan.',
  },
];

export const PASSING_TECHNIQUES: Array<TechniqueMeta<PassingTechniqueId>> = [
  {
    id: 'bawah',
    label: 'Passing Bawah',
    shortLabel: 'Bawah',
    tempo: 'Forearm Pass',
    desc: 'Kuda-kuda rendah, kedua lengan lurus dan dirapatkan di depan pinggang. Bola memantul di lengan bawah lalu diarahkan mulus ke Tosser.',
    cue: 'Ayunan berasal dari bahu dan dorongan lutut, bukan menekuk siku.',
  },
  {
    id: 'atas',
    label: 'Passing Atas',
    shortLabel: 'Atas',
    tempo: 'Finger Pass / Set',
    desc: 'Lutut sedikit ditekuk, jari-jari tangan dibuka membentuk mangkuk/segitiga di atas dahi. Dorong bola lentur melengkung tinggi ke sasaran.',
    cue: 'Bola hanya menyentuh ruas jari, bukan telapak tangan (hindari double).',
  },
  {
    id: 'dig',
    label: 'Dig (Tahan Smash)',
    shortLabel: 'Dig',
    tempo: 'Bertahan Rendah',
    desc: 'Sikap jongkok sangat rendah dengan pusat gravitasi turun untuk meredam smash keras lurus lawan agar bola memantul ke atas tetap hidup.',
    cue: 'Posisi siap sebelum spiker memukul; tahan platform stabil.',
  },
  {
    id: 'bola_jauh',
    label: 'Passing Bola Jauh',
    shortLabel: 'Bola Jauh',
    tempo: 'Lari & Jangkau',
    desc: 'Pemain berlari cepat menjangkau bola pendek/jauh di dekat garis serang lalu melambungkannya tinggi agar Tosser sempat mengatur serangan.',
    cue: 'Ketinggian bola lebih penting agar memberi waktu bagi rekan setim.',
  },
];

export const SPIKE_TECHNIQUES: SpikeTechniqueMeta[] = [
  {
    id: 'open',
    label: 'Open Spike',
    shortLabel: 'Open',
    tempo: 'Lurus Tinggi',
    desc: 'Umpan tinggi dan lebar ke sisi luar net (posisi 4/2), lalu disambar lurus menukik keras menembus block menuju area belakang lawan.',
    cue: 'Ideal untuk serangan utama & bola pertama yang kurang sempurna.',
  },
  {
    id: 'quick',
    label: 'Quick Spike (Quicker)',
    shortLabel: 'Quick',
    tempo: 'Cepat Menukik',
    desc: 'Umpan sangat pendek dan cepat tepat di atas net dekat Tosser. Middle Blocker memukul lurus super tajam sebelum blocker lawan siap menutup.',
    cue: 'Menyulitkan blocker lawan karena hampir tidak ada waktu bereaksi.',
  },
  {
    id: 'semi',
    label: 'Semi Spike',
    shortLabel: 'Semi',
    tempo: 'Tempo Sedang',
    desc: 'Umpan setinggi sedang (±1–1,2 m di atas net) antara posisi Quick dan Open. Dipukul lurus terarah ke celah pertahanan lawan.',
    cue: 'Cocok untuk variasi serangan cepat yang lebih aman dan akurat.',
  },
  {
    id: 'back_attack',
    label: 'Back Attack (Pipe)',
    shortLabel: 'Pipe / 3m',
    tempo: 'Baris Belakang',
    desc: 'Serangan dari pemain belakang yang melompat sebelum garis 3 m lalu memukul lurus kencang dari tengah lapangan melewati blok.',
    cue: 'Wajib tolakan di belakang garis 3 m, mendarat boleh di depannya.',
  },
  {
    id: 'slide',
    label: 'Slide Attack',
    shortLabel: 'Slide',
    tempo: 'Geser Samping',
    desc: 'Umpan cepat rendah menyamping ke belakang Tosser. Penyerang melompat satu kaki lalu memukul lurus menyilang ke sudut jauh.',
    cue: 'Membuka ruang serangan lebar di sisi kanan net.',
  },
  {
    id: 'cross_court',
    label: 'Smash Silang (Cross)',
    shortLabel: 'Silang',
    tempo: 'Sudut Tajam',
    desc: 'Smash lurus super tajam menyilang dari ujung kiri depan ke garis samping kanan lawan untuk menghindari jangkauan blocker lurus.',
    cue: 'Putar pinggang & pergelangan tangan saat kontak di puncak lompatan.',
  },
  {
    id: 'roll_shot',
    label: 'Roll Shot (Pelintir)',
    shortLabel: 'Roll Shot',
    tempo: 'Topspin Terarah',
    desc: 'Pukulan smash setengah tenaga yang dipelintir dengan putaran topspin melewati ujung jari block dan jatuh tajam di belakang blocker.',
    cue: 'Efektif ketika umpan agak jauh dari net atau dihadapkan double block.',
  },
  {
    id: 'tip',
    label: 'Tip / Dink',
    shortLabel: 'Tip / Dink',
    tempo: 'Bola Tipuan',
    desc: 'Pura-pura melakukan smash keras di puncak lompatan, lalu bola hanya disentuh lembut dengan ujung jari melewati atas block ke area kosong.',
    cue: 'Menipu blocker & pemain bertahan yang mundur terlalu jauh.',
  },
];

export const FEINT_TECHNIQUES: Array<TechniqueMeta<FeintTechniqueId>> = [
  {
    id: 'tip_dink',
    label: 'Tip / Dink (Tipuan Spiker)',
    shortLabel: 'Tip / Dink',
    tempo: 'Sentuhan Halus',
    desc: 'Spiker melompat penuh seolah smash keras untuk mengundang blocker melompat, namun bola justru didorong halus melewati atas blok ke area pendek.',
    cue: 'Gunakan ujung jari yang lentur agar bola jatuh cepat di belakang block.',
  },
  {
    id: 'setter_dump',
    label: 'Setter Dump (Tipuan Tosser)',
    shortLabel: 'Setter Dump',
    tempo: 'Sentuhan Ke-2',
    desc: 'Tosser melompat seolah akan mengumpan ke spiker, lalu tiba-tiba mendorong bola langsung pada sentuhan kedua ke sudut kosong lawan!',
    cue: 'Sangat mengejutkan bila blok lawan telanjur fokus pada spiker utama.',
  },
  {
    id: 'fake_quick',
    label: 'Fake Quick → Open',
    shortLabel: 'Fake Quick',
    tempo: 'Pancingan Blok',
    desc: 'Middle Blocker melompat duluan pura-pura Quick untuk menarik blocker lawan ke tengah, ternyata Tosser melebar ke Spiker kiri yang bebas tanpa block!',
    cue: 'Kunci taktik tim: lari umpan tipuan harus sama meyakinkannya dengan asli.',
  },
  {
    id: 'fake_front_pipe',
    label: 'Fake Depan → Pipe (3m)',
    shortLabel: 'Fake → Pipe',
    tempo: 'Serangan Lapis 2',
    desc: 'Spiker depan melompat keras seolah menyambar bola pertama untuk memecah blok, bola sebenarnya diarahkan ke pemain belakang yang smash dari garis 3 m.',
    cue: 'Menyisakan jalur tembak lurus terbuka bagi penyerang belakang.',
  },
  {
    id: 'fake_slide',
    label: 'Fake Slide → Quick',
    shortLabel: 'Fake Slide',
    tempo: 'Silang Menipu',
    desc: 'Pemain depan kanan berlari menyamping pura-pura Slide menarik blocker ikut bergeser, namun Tosser memberi umpan Quick tajam lurus di tengah net!',
    cue: 'Kombinasi gerak menyamping & umpan cepat merobek formasi blok ganda.',
  },
];

function indexById<T extends string>(list: Array<TechniqueMeta<T>>): Record<T, TechniqueMeta<T>> {
  return list.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<T, TechniqueMeta<T>>,
  );
}

export const SERVE_META_MAP = indexById(SERVE_TECHNIQUES);
export const PASSING_META_MAP = indexById(PASSING_TECHNIQUES);
export const SPIKE_META_MAP = indexById(SPIKE_TECHNIQUES);
export const FEINT_META_MAP = indexById(FEINT_TECHNIQUES);

export interface PlayerRolePreset {
  code: PlayerRoleCode;
  label: string;
  desc: string;
  detailedDesc: string;
  duties: string[];
  ruleNote: string;
  zoneTip: string;
  isLibero?: boolean;
}

export const PLAYER_ROLES: PlayerRolePreset[] = [
  {
    code: 'S',
    label: 'Tosser',
    desc: 'Pengumpan / pengatur serangan (Setter)',
    detailedDesc:
      'Tosser (Setter) adalah pengatur ritme dan otak serangan tim. Ia biasanya mengambil sentuhan kedua untuk memberikan umpan matang (Open, Quick, Semi, Pipe, atau Slide) kepada penyerang.',
    duties: [
      'Mengarahkan bola ke spiker dengan umpan atas yang akurat.',
      'Membaca posisi blocker lawan untuk memilih variasi serangan.',
      'Membantu bertahan dan melakukan tip/dump bila ada celah.',
    ],
    ruleNote: 'Boleh menyentuh bola di mana saja, namun pemain belakang tidak boleh smash/block di atas net dari zona serang.',
    zoneTip: 'Posisi ideal di depan kanan/tengah (Zona 2–3) saat transisi serangan.',
  },
  {
    code: 'OH',
    label: 'Spiker',
    desc: 'Penyerang utama sisi kiri (Outside Hitter)',
    detailedDesc:
      'Spiker (Outside Hitter) adalah penyerang utama tim dari sisi kiri net. Selain mematikan bola dengan Open/Semi Spike, ia juga wajib mahir menerima servis dan bertahan.',
    duties: [
      'Mengeksekusi Open Spike, Semi, atau Tip dari sisi kiri (Zona 4).',
      'Membantu passing bawah saat menerima servis lawan.',
      'Ikut menutup block di sisi luar bersama Middle Blocker.',
    ],
    ruleNote: 'Wajib memperhatikan posisi rotasi sebelum servis dilakukan.',
    zoneTip: 'Depan kiri (Zona 4) atau menyerang belakang kiri (Zona 5/6).',
  },
  {
    code: 'OP',
    label: 'Opposite',
    desc: 'Spiker kanan & cadangan pengumpan',
    detailedDesc:
      'Opposite Hitter adalah penyerang yang posisinya selalu berseberangan diagonal dengan Tosser. Ia menjadi andalan serangan sisi kanan dan pengumpan cadangan bila Tosser mengambil bola pertama.',
    duties: [
      'Menyelesaikan serangan dari sisi kanan net (Zona 2) & back attack (Zona 1).',
      'Menggantikan peran Tosser memberi umpan saat bola pertama menuju Tosser.',
      'Menghadang spiker utama (Outside Hitter) lawan saat blocking.',
    ],
    ruleNote: 'Menjadi opsi serangan kuat baik di depan maupun di belakang garis 3 m.',
    zoneTip: 'Depan kanan (Zona 2) dan belakang kanan (Zona 1).',
  },
  {
    code: 'MB',
    label: 'Blocker',
    desc: 'Pemblokir tengah & quick smash (Middle Blocker)',
    detailedDesc:
      'Middle Blocker adalah tembok pertahanan di tengah net sekaligus eksekutor serangan cepat (Quick & Slide). Ia bergerak lincah ke kiri dan kanan untuk membaca arah umpan lawan.',
    duties: [
      'Melakukan block tunggal/ganda di tengah maupun sisi net.',
      'Mengeksekusi Quick Spike dan Slide Attack untuk memecah block lawan.',
      'Menjaga net dari bola tipuan atau bola tanggung lawan.',
    ],
    ruleNote: 'Tangan blocker tidak boleh menyentuh net atau mengganggu lawan sebelum bola dipukul.',
    zoneTip: 'Depan tengah (Zona 3), sering diganti Libero saat berotasi ke belakang.',
  },
  {
    code: 'L',
    label: 'Libero',
    desc: 'Spesialis bertahan & passing bawah',
    detailedDesc:
      'Libero adalah pemain spesialis bertahan dan penerima servis yang beroperasi khusus di barisan belakang. Ia memakai warna jersey berbeda agar mudah dikenali wasit dan penonton.',
    duties: [
      'Menerima servis dan menahan smash keras lawan dengan passing bawah/dig.',
      'Mengalirkan bola yang akurat ke Tosser agar serangan berjalan lancar.',
      'Mengatur komunikasi area pertahanan belakang.',
    ],
    ruleNote: 'Tidak boleh melakukan servis, block, atau smash di atas ketinggian net. Tidak boleh umpan atas di depan garis 3 m untuk di-smash langsung.',
    zoneTip: 'Khusus barisan belakang (Zona 5, 6, dan 1), terutama tengah belakang (Zona 6).',
    isLibero: true,
  },
  {
    code: 'SV',
    label: 'Server',
    desc: 'Pengambil servis pembuka reli',
    detailedDesc:
      'Server adalah pemain yang sedang mendapat giliran melakukan servis dari belakang garis akhir (end line) untuk memulai setiap reli dan menekan pertahanan lawan.',
    duties: [
      'Melakukan servis bawah, servis atas, float, atau jump serve secara konsisten.',
      'Mengarahkan bola ke celah kosong atau penerima terlemah lawan.',
      'Segera masuk ke lapangan dalam posisi siap bertahan setelah memukul bola.',
    ],
    ruleNote: 'Kaki tidak boleh menginjak atau melewati garis belakang sebelum bola dipukul.',
    zoneTip: 'Di zona servis (Zona 1) di luar garis belakang lapangan.',
  },
  {
    code: 'AR',
    label: 'All-Round',
    desc: 'Pemain serbaguna (latihan mini voli)',
    detailedDesc:
      'All-Round adalah pemain serbaguna yang mampu melakukan servis, passing, umpan, smash, maupun block secara bergantian. Sangat umum dipakai pada latihan PJOK dan mini voli (4v4 / 2v2).',
    duties: [
      'Beradaptasi cepat sebagai passer, tosser, atau spiker sesuai arah bola.',
      'Menjaga kekompakan jarak antar pemain di seluruh area lapangan.',
      'Mempelajari seluruh teknik dasar bola voli secara seimbang.',
    ],
    ruleNote: 'Mengikuti aturan dasar rotasi dan maksimal 3 kali sentuhan per tim.',
    zoneTip: 'Fleksibel menutup ruang kosong di seluruh zona lapangan.',
  },
];

export const ROLE_META_MAP: Record<PlayerRoleCode, PlayerRolePreset> = PLAYER_ROLES.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<PlayerRoleCode, PlayerRolePreset>,
);

export const RALLY_MODES: Array<{ id: RallyMode; label: string; desc: string }> = [
  { id: 'reli', label: 'Reli Lengkap', desc: 'Servis → Passing → Tosser → Smash → Block' },
  { id: 'servis', label: 'Servis', desc: 'Pilih Servis Bawah, Atas, Jump Float, atau Jump Serve' },
  { id: 'passing', label: 'Passing', desc: 'Pilih Passing Bawah, Atas, Dig, atau Bola Jauh' },
  { id: 'smash', label: 'Spike / Smash', desc: 'Pilih Open, Quick, Semi, Pipe, Slide, Silang, Roll Shot, atau Tip' },
  { id: 'tipuan', label: 'Tipuan', desc: 'Tip/Dink, Setter Dump, Fake Quick, Fake Pipe, & Fake Slide' },
  { id: 'block', label: 'Block Net', desc: 'Bendungan ganda/tunggal di depan net saat smash' },
];

export interface PlayerTokenData {
  id: string;
  team: TeamSide;
  number: number; // 1..6 position number
  roleCode: PlayerRoleCode;
  role: string; // e.g., 'Tosser', 'Spiker', 'Blocker', 'Libero'
  roleFull: string;
  customName: string; // optional student/player name set by teacher
  x: number; // meters (-4.5..4.5 court, free zone up to +-6.2)
  z: number; // meters (-9..9 court; biru = +Z near, oranye = -Z far)
  isLibero?: boolean;
}

export function getPlayerCaption(p: PlayerTokenData): string {
  const clean = p.customName.trim();
  return clean ? `${clean} (${p.role})` : `${p.role} #${p.number}`;
}

export const COURT_DIMENSIONS = {
  length: 18, // meters along Z (-9 to +9)
  width: 9, // meters along X (-4.5 to +4.5)
  halfLength: 9,
  halfWidth: 4.5,
  attackLine: 3, // meters from center net line
  freeZoneSide: 3,
  freeZoneEnd: 3.5,
  netWidth: 9.5,
  netBandHeight: 1.0,
};

export const NET_HEIGHTS: Record<NetCategory, { height: number; label: string; short: string }> = {
  putra: { height: 2.43, label: 'Putra (2,43 m)', short: 'Putra 2,43m' },
  putri: { height: 2.24, label: 'Putri (2,24 m)', short: 'Putri 2,24m' },
  sd_putra: { height: 2.1, label: 'SD Putra (2,10 m)', short: 'SD Pa 2,10m' },
  sd_putri: { height: 2.0, label: 'SD Putri (2,00 m)', short: 'SD Pi 2,00m' },
};

export const TEAM_FORMAT_META: Record<
  TeamFormat,
  { label: string; perTeam: number; total: number; desc: string }
> = {
  '6v6': {
    label: '6 vs 6',
    perTeam: 6,
    total: 12,
    desc: 'Standar resmi (18 × 9 m)',
  },
  '4v4': {
    label: '4 vs 4',
    perTeam: 4,
    total: 8,
    desc: 'Mini voli SD / latihan',
  },
  '2v2': {
    label: '2 vs 2',
    perTeam: 2,
    total: 4,
    desc: 'Latihan berpasangan',
  },
};

function mirrorTeam(players: PlayerTokenData[]): PlayerTokenData[] {
  return players.map((p) => ({
    ...p,
    id: `oranye-${p.number}`,
    team: 'oranye',
    x: -p.x,
    z: -p.z,
  }));
}

export function buildFormation(format: TeamFormat): PlayerTokenData[] {
  if (format === '6v6') {
    const biru: PlayerTokenData[] = [
      { id: 'biru-1', team: 'biru', number: 1, roleCode: 'S', role: 'Tosser', roleFull: 'Tosser / Server (Belakang Kanan)', customName: '', x: 2.8, z: 6.2 },
      { id: 'biru-2', team: 'biru', number: 2, roleCode: 'OP', role: 'Opposite', roleFull: 'Opposite / Spiker Kanan (Depan Kanan)', customName: '', x: 2.8, z: 2.0 },
      { id: 'biru-3', team: 'biru', number: 3, roleCode: 'MB', role: 'Blocker', roleFull: 'Middle Blocker (Depan Tengah)', customName: '', x: 0, z: 1.75 },
      { id: 'biru-4', team: 'biru', number: 4, roleCode: 'OH', role: 'Spiker', roleFull: 'Spiker / Outside Hitter (Depan Kiri)', customName: '', x: -2.8, z: 2.15 },
      { id: 'biru-5', team: 'biru', number: 5, roleCode: 'OH', role: 'Spiker', roleFull: 'Spiker Belakang Kiri (Bertahan)', customName: '', x: -2.8, z: 6.15 },
      { id: 'biru-6', team: 'biru', number: 6, roleCode: 'L', role: 'Libero', roleFull: 'Libero / Spesialis Passing (Belakang Tengah)', customName: '', x: 0, z: 6.75, isLibero: true },
    ];
    return [...biru, ...mirrorTeam(biru)];
  }

  if (format === '4v4') {
    const biru: PlayerTokenData[] = [
      { id: 'biru-1', team: 'biru', number: 1, roleCode: 'S', role: 'Tosser', roleFull: 'Tosser / Server', customName: '', x: 2.2, z: 5.8 },
      { id: 'biru-2', team: 'biru', number: 2, roleCode: 'OH', role: 'Spiker', roleFull: 'Spiker Kanan', customName: '', x: 2.2, z: 2.0 },
      { id: 'biru-3', team: 'biru', number: 3, roleCode: 'MB', role: 'Blocker', roleFull: 'Blocker Kiri', customName: '', x: -2.2, z: 2.0 },
      { id: 'biru-4', team: 'biru', number: 4, roleCode: 'L', role: 'Libero', roleFull: 'Libero / Passing Bawah', customName: '', x: -2.2, z: 5.8, isLibero: true },
    ];
    return [...biru, ...mirrorTeam(biru)];
  }

  const biru: PlayerTokenData[] = [
    { id: 'biru-1', team: 'biru', number: 1, roleCode: 'S', role: 'Tosser', roleFull: 'Tosser / Server', customName: '', x: 2.0, z: 4.8 },
    { id: 'biru-2', team: 'biru', number: 2, roleCode: 'OH', role: 'Spiker', roleFull: 'Spiker / Penerima', customName: '', x: -2.0, z: 4.8 },
  ];
  return [...biru, ...mirrorTeam(biru)];
}

/**
 * Rotates players on each team clockwise by one position slot (standard volleyball rotation).
 */
export function rotatePlayersClockwise(players: PlayerTokenData[]): PlayerTokenData[] {
  const rotateSide = (team: TeamSide): PlayerTokenData[] => {
    const side = players.filter((p) => p.team === team).sort((a, b) => a.number - b.number);
    if (side.length < 2) return side;
    const coords = side.map((p) => ({ x: p.x, z: p.z }));
    return side.map((p, idx) => {
      const prevIdx = (idx - 1 + side.length) % side.length;
      return {
        ...p,
        x: coords[prevIdx].x,
        z: coords[prevIdx].z,
      };
    });
  };
  return [...rotateSide('biru'), ...rotateSide('oranye')];
}
