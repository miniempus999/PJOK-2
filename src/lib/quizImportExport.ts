import type { QuizQuestion, TechniqueId } from '../types/pjok';

export interface ParsedQuizDraft extends Omit<QuizQuestion, 'id'> {
  tempId: string;
  selected: boolean;
  missingKey?: boolean;
}

export type ImportDefaultTechnique = 'auto' | TechniqueId;

const VALID_TECHNIQUES = new Set<TechniqueId>([
  'passing_bawah',
  'passing_atas',
  'servis_bawah',
  'servis_atas',
  'sb_passing_dalam',
  'sb_kontrol_bola',
  'sb_menendang_punggung',
  'sb_sundulan',
]);

const LETTER_TO_INDEX: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };

function detectTechnique(text: string, fallback: ImportDefaultTechnique): TechniqueId {
  const lower = text.toLowerCase();
  if (lower.includes('sb_passing_dalam') || lower.includes('passing kaki dalam') || lower.includes('passing dalam')) {
    return 'sb_passing_dalam';
  }
  if (lower.includes('sb_kontrol_bola') || lower.includes('kontrol bola') || lower.includes('stop bola')) {
    return 'sb_kontrol_bola';
  }
  if (lower.includes('sb_menendang_punggung') || lower.includes('shooting') || lower.includes('menendang')) {
    return 'sb_menendang_punggung';
  }
  if (lower.includes('sb_sundulan') || lower.includes('sundul') || lower.includes('heading')) {
    return 'sb_sundulan';
  }
  if (lower.includes('passing_atas') || lower.includes('passing atas')) return 'passing_atas';
  if (lower.includes('servis_atas') || lower.includes('servis atas') || lower.includes('service atas')) {
    return 'servis_atas';
  }
  if (
    lower.includes('servis_bawah') ||
    lower.includes('servis bawah') ||
    lower.includes('service bawah')
  ) {
    return 'servis_bawah';
  }
  if (lower.includes('passing_bawah') || lower.includes('passing bawah')) return 'passing_bawah';

  if (fallback === 'auto') {
    if (/(kaki dalam|umpan pendek.*sepak)/.test(lower)) return 'sb_passing_dalam';
    if (/(meredam|kontrol bola|menghentikan bola)/.test(lower)) return 'sb_kontrol_bola';
    if (/(punggung kaki|tendangan keras|mistar|gawang)/.test(lower)) return 'sb_menendang_punggung';
    if (/(dahi.*bola|menyundul|ubun-ubun|heading)/.test(lower)) return 'sb_sundulan';
    if (/(dahi|atas kepala.*jari|mangkuk|umpan halus|ujung jari)/.test(lower)) {
      return 'passing_atas';
    }
    if (/(lambung.*kepala|overhand|top\s*spin|pukul.*atas|telapak tangan.*servis)/.test(lower)) {
      return 'servis_atas';
    }
    if (/(penyangga bola|ayun.*bawah|depan pinggang|underhand|pukul.*bawah)/.test(lower)) {
      return 'servis_bawah';
    }
    if (/(lengan bawah|pergelangan|siku lurus|kuda-kuda.*terima|pantul.*datar)/.test(lower)) {
      return 'passing_bawah';
    }
    return 'passing_bawah';
  }

  return fallback;
}

function sanitizeSafeMediaUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

function parseCorrectIndex(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 3) {
    return raw;
  }
  if (typeof raw === 'string') {
    const clean = raw.trim().toUpperCase();
    if (clean in LETTER_TO_INDEX) return LETTER_TO_INDEX[clean];
    const num = Number(clean);
    if (Number.isInteger(num) && num >= 0 && num <= 3) return num;
    if (num >= 1 && num <= 4) return num - 1;
  }
  return null;
}

export function parseQuestionsFromJson(
  rawText: string,
  defaultTech: ImportDefaultTechnique,
): { drafts: ParsedQuizDraft[]; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      drafts: [],
      error: 'Format JSON tidak valid. Periksa tanda kurung, koma, atau unduh Template JSON.',
    };
  }

  const list = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' &&
        parsed !== null &&
        Array.isArray((parsed as { questions?: unknown }).questions)
      ? (parsed as { questions: unknown[] }).questions
      : typeof parsed === 'object' &&
          parsed !== null &&
          Array.isArray((parsed as { soal?: unknown }).soal)
        ? (parsed as { soal: unknown[] }).soal
        : null;

  if (!list) {
    return {
      drafts: [],
      error: 'JSON harus berupa array soal [...] atau objek { "questions": [...] }.',
    };
  }

  const now = Date.now();
  const drafts: ParsedQuizDraft[] = [];

  list.forEach((entry, idx) => {
    if (typeof entry !== 'object' || entry === null) return;
    const obj = entry as Record<string, unknown>;

    const prompt = String(obj.prompt ?? obj.pertanyaan ?? obj.soal ?? '').trim();
    const rawOpts = Array.isArray(obj.options)
      ? obj.options
      : Array.isArray(obj.pilihan)
        ? obj.pilihan
        : [];
    const options = rawOpts.slice(0, 4).map((o) => String(o ?? '').trim());

    if (!prompt || options.length < 4 || options.some((o) => !o)) return;

    const rawTech = String(obj.techniqueId ?? obj.teknik ?? '').trim();
    const techId: TechniqueId = VALID_TECHNIQUES.has(rawTech as TechniqueId)
      ? (rawTech as TechniqueId)
      : detectTechnique(`${rawTech} ${prompt} ${options.join(' ')}`, defaultTech);

    const parsedKey = parseCorrectIndex(
      obj.correctIndex ?? obj.kunci ?? obj.kunciJawaban ?? obj.jawaban,
    );
    const explanation = String(obj.explanation ?? obj.pembahasan ?? '').trim() || undefined;
    const mediaUrl = sanitizeSafeMediaUrl(obj.mediaUrl ?? obj.media ?? obj.gambar ?? obj.video);

    drafts.push({
      tempId: `imp-json-${now}-${idx}`,
      techniqueId: techId,
      prompt,
      options: [options[0], options[1], options[2], options[3]],
      correctIndex: parsedKey ?? 0,
      missingKey: parsedKey === null,
      explanation,
      mediaUrl,
      selected: true,
    });
  });

  if (drafts.length === 0) {
    return {
      drafts: [],
      error:
        'Tidak ada soal lengkap yang terbaca. Pastikan setiap soal memiliki pertanyaan dan 4 pilihan (A–D).',
    };
  }

  return { drafts };
}

/**
 * Forgiving parser for Indonesian Word (.docx) / plain-text multiple-choice questions.
 * Supports:
 *   1. Pertanyaan...
 *   A. Pilihan 1
 *   B. Pilihan 2 *   (optional star marks correct answer)
 *   C. Pilihan 3
 *   D. Pilihan 4
 *   Kunci: B          (or Kunci Jawaban / Jawaban / KJ / Answer)
 *   Pembahasan: ...   (optional)
 *   Media: https://... (optional)
 *   Teknik: Servis Atas (optional, or tag [Servis Atas] in question)
 */
export function parseQuestionsFromText(
  rawText: string,
  defaultTech: ImportDefaultTechnique,
): { drafts: ParsedQuizDraft[]; error?: string } {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { drafts: [], error: 'Dokumen kosong atau tidak berisi teks soal.' };
  }

  interface WorkingBlock {
    promptLines: string[];
    options: Partial<Record<'A' | 'B' | 'C' | 'D', string>>;
    correctIndex: number | null;
    explanation?: string;
    mediaUrl?: string;
    techHint?: string;
  }

  const blocks: WorkingBlock[] = [];
  const state: { cur: WorkingBlock | null } = { cur: null };

  const flush = () => {
    if (!state.cur) return;
    const hasPrompt = state.cur.promptLines.join(' ').trim().length > 0;
    const hasOptions = Boolean(
      state.cur.options.A && state.cur.options.B && state.cur.options.C && state.cur.options.D,
    );
    if (hasPrompt && hasOptions) blocks.push(state.cur);
    state.cur = null;
  };

  const startNew = (firstPromptLine: string) => {
    flush();
    state.cur = {
      promptLines: [firstPromptLine],
      options: {},
      correctIndex: null,
    };
  };

  const qStartRe = /^(?:soal\s*)?\d{1,3}\s*[.)]\s+(.+)$/i;
  const optRe = /^(\*)?\s*(?:\(([A-D])\)|([A-D])[.)])\s+(.+)$/i;
  const keyRe = /^(?:kunci(?:\s+jawaban)?|jawaban(?:\s+benar)?|kj|answer)\s*[:=\-]\s*\(?([A-D1-4])\)?/i;
  const expRe = /^(?:pembahasan|penjelasan|keterangan)\s*[:=\-]\s*(.+)$/i;
  const mediaRe = /^(?:media|link|gambar|video|foto|url)\s*[:=\-]\s*(https?:\/\/\S+)/i;
  const techRe = /^(?:teknik|materi|kategori)\s*[:=\-]\s*(.+)$/i;

  for (const line of lines) {
    const active = state.cur;

    // Check standalone answer key line
    const keyMatch = line.match(keyRe);
    if (keyMatch && active) {
      const idx = parseCorrectIndex(keyMatch[1]);
      if (idx !== null) active.correctIndex = idx;
      continue;
    }

    // Check explanation line
    const expMatch = line.match(expRe);
    if (expMatch && active) {
      active.explanation = expMatch[1].trim();
      continue;
    }

    // Check media URL line
    const mediaMatch = line.match(mediaRe);
    if (mediaMatch && active) {
      active.mediaUrl = sanitizeSafeMediaUrl(mediaMatch[1]);
      continue;
    }

    // Check technique tag line
    const techMatch = line.match(techRe);
    if (techMatch && active) {
      active.techHint = techMatch[1].trim();
      continue;
    }

    // Check option line (A–D)
    const optMatch = line.match(optRe);
    if (optMatch && active) {
      const starPrefix = Boolean(optMatch[1]);
      const letter = (optMatch[2] || optMatch[3]).toUpperCase() as 'A' | 'B' | 'C' | 'D';
      let optText = optMatch[4].trim();
      const starSuffix = /\*+\s*$/.test(optText) || /\(benar\)\s*$/i.test(optText);
      if (starSuffix) {
        optText = optText.replace(/\*+\s*$/, '').replace(/\(benar\)\s*$/i, '').trim();
      }
      active.options[letter] = optText;
      if (starPrefix || starSuffix) {
        active.correctIndex = LETTER_TO_INDEX[letter];
      }
      continue;
    }

    // Check numbered question start
    const qMatch = line.match(qStartRe);
    if (qMatch) {
      startNew(qMatch[1].trim());
      continue;
    }

    // If current block already has all 4 options and a non-meta line arrives, treat as next question
    if (active && active.options.A && active.options.B && active.options.C && active.options.D) {
      startNew(line);
      continue;
    }

    // Otherwise append to current question prompt (or start first question if unnumbered)
    if (!active) {
      startNew(line);
    } else if (!active.options.A) {
      active.promptLines.push(line);
    }
  }
  flush();

  const now = Date.now();
  const drafts: ParsedQuizDraft[] = blocks.map((b, idx) => {
    const rawPrompt = b.promptLines.join(' ').trim();
    const tagMatch = rawPrompt.match(/^\[([^\]]+)\]\s*(.+)$/);
    const cleanPrompt = tagMatch ? tagMatch[2].trim() : rawPrompt;
    const techSource = b.techHint
      ? b.techHint
      : tagMatch
        ? tagMatch[1]
        : `${cleanPrompt} ${b.options.A} ${b.options.B} ${b.options.C} ${b.options.D} ${b.explanation ?? ''}`;
    const techId = detectTechnique(techSource, defaultTech);

    return {
      tempId: `imp-doc-${now}-${idx}`,
      techniqueId: techId,
      prompt: cleanPrompt,
      options: [b.options.A!, b.options.B!, b.options.C!, b.options.D!],
      correctIndex: b.correctIndex ?? 0,
      missingKey: b.correctIndex === null,
      explanation: b.explanation,
      mediaUrl: b.mediaUrl,
      selected: true,
    };
  });

  if (drafts.length === 0) {
    return {
      drafts: [],
      error:
        'Format soal belum terbaca. Gunakan nomor (1.), pilihan A–D (A. ... B. ... C. ... D. ...), dan Kunci: B.',
    };
  }

  return { drafts };
}

export async function parseQuestionsFromDocxFile(
  file: File,
  defaultTech: ImportDefaultTechnique,
): Promise<{ drafts: ParsedQuizDraft[]; error?: string }> {
  try {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return parseQuestionsFromText(result.value, defaultTech);
  } catch {
    return {
      drafts: [],
      error:
        'Gagal membaca file Word (.docx). Pastikan file berformat .docx (bukan .doc lama) atau salin-tempel teks soal.',
    };
  }
}

export function downloadJsonTemplate() {
  const sample = [
    {
      techniqueId: 'passing_bawah',
      prompt: 'Bagian lengan yang tepat untuk memantulkan bola saat passing bawah adalah...',
      options: [
        'Telapak tangan',
        'Lengan bawah di atas pergelangan tangan',
        'Siku yang ditekuk',
        'Ujung jari tangan',
      ],
      correctIndex: 1,
      explanation: 'Pantulan lengan bawah membuat arah bola rata dan mudah dikendalikan.',
      mediaUrl: '',
    },
    {
      techniqueId: 'servis_atas',
      prompt: 'Pada servis atas, bola dilambungkan agak di depan atas...',
      options: ['Lutut kanan', 'Dada', 'Kepala / bahu pemukul', 'Punggung'],
      correctIndex: 2,
      explanation: 'Memudahkan perkenaan telapak tangan pada titik jangkauan tertinggi.',
      mediaUrl: '',
    },
  ];
  const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'template-bank-soal-voli.json';
  a.click();
  URL.revokeObjectURL(url);
}

export function exportQuestionsToJson(questions: QuizQuestion[]) {
  // Strip transient local blob URLs before exporting
  const clean = questions.map((q) => ({
    techniqueId: q.techniqueId,
    prompt: q.prompt,
    options: q.options,
    correctIndex: q.correctIndex,
    ...(q.explanation ? { explanation: q.explanation } : {}),
    ...(q.mediaUrl && !q.mediaUrl.startsWith('blob:') ? { mediaUrl: q.mediaUrl } : {}),
  }));
  const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bank-soal-voli-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadDraftsAsJson(drafts: ParsedQuizDraft[], sourceName?: string | null) {
  const clean = drafts.map((d) => ({
    techniqueId: d.techniqueId,
    prompt: d.prompt,
    options: d.options,
    correctIndex: d.correctIndex,
    ...(d.explanation ? { explanation: d.explanation } : {}),
    ...(d.mediaUrl && !d.mediaUrl.startsWith('blob:') ? { mediaUrl: d.mediaUrl } : {}),
  }));
  const baseName = sourceName
    ? sourceName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase()
    : 'hasil-konversi-soal';
  const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseName}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
