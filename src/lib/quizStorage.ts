import type { QuizQuestion, TechniqueId } from '../types/pjok';

const STORAGE_KEY = 'volitrack_pjok_quiz_bank_v1';

export const DEFAULT_QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'pb-1',
    techniqueId: 'passing_bawah',
    prompt: 'Bagian lengan manakah yang paling tepat untuk memantulkan bola saat passing bawah?',
    options: [
      'Telapak tangan terbuka',
      'Lengan bawah tepat di atas pergelangan tangan',
      'Siku yang ditekuk',
      'Ujung jari-jari tangan',
    ],
    correctIndex: 1,
    explanation: 'Perkenaan di bagian dalam lengan bawah (di atas pergelangan) membuat pantulan datar dan terkendali.',
  },
  {
    id: 'pb-2',
    techniqueId: 'passing_bawah',
    prompt: 'Bagaimana posisi kedua siku yang benar saat melakukan perkenaan bola passing bawah?',
    options: [
      'Lurus terkunci rapat di depan badan',
      'Ditekuk 90° agar empuk',
      'Salah satu siku ditekuk',
      'Ditarik tinggi di atas kepala',
    ],
    correctIndex: 0,
    explanation: 'Kedua siku harus lurus dan terkunci agar bidang pantul bola rata dan tidak melenceng.',
  },
  {
    id: 'pb-3',
    techniqueId: 'passing_bawah',
    prompt: 'Mengapa kedua lutut perlu ditekuk saat menerima bola passing bawah?',
    options: [
      'Agar badan terlihat lebih pendek',
      'Supaya bola memantul ke belakang',
      'Sebagai kuda-kuda stabil dan sumber dorongan ke atas',
      'Agar tangan tidak perlu digerakkan',
    ],
    correctIndex: 2,
    explanation: 'Dorongan kaki dan lutut membantu arah bola melambung halus ke depan.',
  },
  {
    id: 'pa-1',
    techniqueId: 'passing_atas',
    prompt: 'Di manakah posisi tangan yang benar saat bersiap menerima bola passing atas?',
    options: [
      'Di depan dada rapat',
      'Di atas / sedikit di depan dahi membentuk mangkuk',
      'Di samping pinggang',
      'Di bawah lutut',
    ],
    correctIndex: 1,
    explanation: 'Tangan di atas dahi memudahkan pandangan ke bola sekaligus dorongan jari yang simetris.',
  },
  {
    id: 'pa-2',
    techniqueId: 'passing_atas',
    prompt: 'Bagian tangan yang digunakan untuk mendorong bola pada passing atas adalah...',
    options: [
      'Seluruh telapak tangan',
      'Punggung tangan',
      'Ruas ujung jari-jari tangan yang lentur',
      'Pergelangan tangan',
    ],
    correctIndex: 2,
    explanation: 'Dorongan memakai jari-jari tangan menghasilkan umpan halus tanpa memukul keras.',
  },
  {
    id: 'sb-1',
    techniqueId: 'servis_bawah',
    prompt: 'Bagi pemain bertangan kanan, tangan manakah yang memegang/menyangga bola sebelum servis bawah?',
    options: [
      'Tangan kanan',
      'Tangan kiri di depan pinggang–dada',
      'Kedua tangan di atas kepala',
      'Bola diletakkan di lantai',
    ],
    correctIndex: 1,
    explanation: 'Tangan non-dominan (kiri) menyangga bola, sementara tangan kanan mengayun dari bawah untuk memukul.',
  },
  {
    id: 'sb-2',
    techniqueId: 'servis_bawah',
    prompt: 'Bagaimana arah ayunan lengan pemukul pada servis bawah agar bola melewati net?',
    options: [
      'Dari bawah belakang ke depan atas dengan lengan lurus',
      'Dari atas kepala ke bawah lantai',
      'Memutar ke samping kanan',
      'Ditahan diam di depan perut',
    ],
    correctIndex: 0,
    explanation: 'Ayunan lurus dari bawah ke depan atas menghasilkan tenaga cukup agar bola melambung melintasi net.',
  },
  {
    id: 'sa-1',
    techniqueId: 'servis_atas',
    prompt: 'Saat melakukan servis atas, ke manakah bola sebaiknya dilambungkan sebelum dipukul?',
    options: [
      'Tinggi tepat di belakang kepala',
      'Lurus ke atas agak di depan atas kepala/bahu pemukul',
      'Rendah sejajar lutut',
      'Jauh ke samping kiri badan',
    ],
    correctIndex: 1,
    explanation: 'Lambungan lurus agak di depan atas kepala memudahkan pukulan tepat saat lengan mencapai jangkauan tertinggi.',
  },
  {
    id: 'sa-2',
    techniqueId: 'servis_atas',
    prompt: 'Bagian tangan yang digunakan untuk memukul bola pada servis atas adalah...',
    options: [
      'Pergelangan tangan dalam',
      'Punggung tangan',
      'Telapak tangan terbuka dengan jari-jari rapat',
      'Ujung siku yang ditekuk',
    ],
    correctIndex: 2,
    explanation: 'Telapak tangan terbuka dengan jari rapat membuat arah dan tenaga pukulan servis atas lebih terarah dan kuat.',
  },
  // === Default Bank Soal Sepak Bola ===
  {
    id: 'sb-pd-1',
    techniqueId: 'sb_passing_dalam',
    prompt: 'Bagian kaki manakah yang paling tepat untuk melakukan umpan pendek akurat dalam sepak bola?',
    options: [
      'Ujung jari kaki',
      'Kaki bagian dalam (sisi lengkung dalam)',
      'Tumit kaki belakang',
      'Bagian luar betis',
    ],
    correctIndex: 1,
    explanation: 'Kaki bagian dalam memiliki bidang sentuh lebar sehingga arah passing datar lebih terkendali dan akurat.',
  },
  {
    id: 'sb-pd-2',
    techniqueId: 'sb_passing_dalam',
    prompt: 'Di manakah posisi kaki tumpuan yang benar saat melakukan passing kaki dalam?',
    options: [
      'Jauh di belakang bola',
      'Di samping bola dengan lutut sedikit ditekuk',
      'Di depan bola menghadap gawang sendiri',
      'Mengangkat tinggi di udara',
    ],
    correctIndex: 1,
    explanation: 'Kaki tumpuan di samping bola dengan lutut sedikit ditekuk menjaga keseimbangan dan arah tendangan.',
  },
  {
    id: 'sb-kb-1',
    techniqueId: 'sb_kontrol_bola',
    prompt: 'Apa tujuan menarik kaki sedikit ke belakang saat mengontrol bola datar yang datang?',
    options: [
      'Agar bola terpantul jauh ke lawan',
      'Untuk meredam laju bola agar berhenti dekat kaki',
      'Supaya wasit menghentikan permainan',
      'Agar bola melambung tinggi di atas kepala',
    ],
    correctIndex: 1,
    explanation: 'Gerakan menarik kaki meredam energi bola sehingga bola mudah dikuasai untuk aksi berikutnya.',
  },
  {
    id: 'sb-kb-2',
    techniqueId: 'sb_kontrol_bola',
    prompt: 'Sikap kedua lutut yang ideal ketika bersiap menerima atau menghentikan bola adalah...',
    options: [
      'Lurus kaku terkunci',
      'Ditekuk lentur dengan kaki selebar bahu',
      'Berdiri dengan satu kaki di atas lutut',
      'Rapat menempel tanpa jarak',
    ],
    correctIndex: 1,
    explanation: 'Lutut yang lentur menurunkan pusat gravitasi sehingga siswa mudah menyesuaikan arah datangnya bola.',
  },
  {
    id: 'sb-mp-1',
    techniqueId: 'sb_menendang_punggung',
    prompt: 'Agar tendangan keras ke gawang tidak melambung jauh di atas mistar, bagaimana posisi badan saat menendang?',
    options: [
      'Condong jauh ke belakang',
      'Sedikit condong ke depan menghadap bola',
      'Duduk miring ke samping',
      'Menengadah ke langit',
    ],
    correctIndex: 1,
    explanation: 'Condong sedikit ke depan membuat lintasan bola lebih datar, terarah, dan bertenaga menuju gawang.',
  },
  {
    id: 'sb-mp-2',
    techniqueId: 'sb_menendang_punggung',
    prompt: 'Bagian kaki manakah yang umum dipakai untuk menghasilkan tendangan keras jarak jauh (shooting)?',
    options: [
      'Punggung kaki (kura-kura kaki)',
      'Telapak kaki bawah',
      'Tumit bagian belakang',
      'Pergelangan kaki samping',
    ],
    correctIndex: 0,
    explanation: 'Punggung kaki menghasilkan tenaga maksimal dan lintasan lurus saat melakukan shooting ke gawang.',
  },
  {
    id: 'sb-sd-1',
    techniqueId: 'sb_sundulan',
    prompt: 'Bagian kepala manakah yang paling tepat dan aman untuk menyundul bola?',
    options: [
      'Ubun-ubun / puncak kepala',
      'Dahi (kening bagian depan)',
      'Bagian belakang kepala',
      'Telinga samping',
    ],
    correctIndex: 1,
    explanation: 'Dahi adalah bagian terkuat sehingga aman dari cedera sekaligus memudahkan mengarahkan bola.',
  },
  {
    id: 'sb-sd-2',
    techniqueId: 'sb_sundulan',
    prompt: 'Bagaimana sikap mata dan bahu yang benar saat akan menyundul bola?',
    options: [
      'Menutup mata rapat dan bahu miring',
      'Mata terbuka mengikuti bola dengan bahu sejajar stabil',
      'Menoleh ke belakang sebelum bola tiba',
      'Mengangkat kedua tangan menutup wajah',
    ],
    correctIndex: 1,
    explanation: 'Mata tetap terbuka membantu ketepatan timing kontak dahi dengan bola dan menjaga keamanan.',
  },
];

export function loadQuizQuestions(): QuizQuestion[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_QUIZ_QUESTIONS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const list = parsed as QuizQuestion[];
      const hasSoccer = list.some((q) => q.techniqueId?.startsWith('sb_'));
      if (!hasSoccer) {
        const soccerDefaults = DEFAULT_QUIZ_QUESTIONS.filter((q) =>
          q.techniqueId.startsWith('sb_'),
        );
        return [...list, ...soccerDefaults];
      }
      return list;
    }
    return DEFAULT_QUIZ_QUESTIONS;
  } catch {
    return DEFAULT_QUIZ_QUESTIONS;
  }
}

export function saveQuizQuestions(questions: QuizQuestion[]) {
  try {
    // Strip temporary blob: URLs before writing to localStorage so broken URLs aren't persisted across reloads
    const sanitized = questions.map((q) =>
      q.mediaUrl && q.mediaUrl.startsWith('blob:')
        ? { ...q, mediaUrl: '', mediaName: '', mediaHint: undefined }
        : q,
    );
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage quota errors
  }
}

export function pickQuizForTechnique(
  allQuestions: QuizQuestion[],
  techniqueId: TechniqueId,
  count = 2,
): QuizQuestion[] {
  const pool = allQuestions.filter((q) => q.techniqueId === techniqueId);
  const source = pool.length > 0 ? pool : allQuestions;
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}
