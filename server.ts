import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

type TechniqueId =
  | 'passing_bawah'
  | 'passing_atas'
  | 'servis_bawah'
  | 'servis_atas'
  | 'sb_passing_dalam'
  | 'sb_kontrol_bola'
  | 'sb_menendang_punggung'
  | 'sb_sundulan';
type DifficultyId = 'mudah' | 'sedang' | 'sulit';
type ModelId = 'gemini-helium' | 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';
type ModelMode = 'auto' | ModelId;

interface ModelInfo {
  id: ModelId;
  label: string;
  description: string;
  group: 'utama' | 'cadangan';
}

const MODEL_CATALOG: ModelInfo[] = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium — Cepat & Akurat',
    description: 'Utama untuk soal PJOK Kurikulum Merdeka',
    group: 'utama',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite — Super Ringan & Hemat Kuota',
    description: 'Kuota besar untuk pemakaian ramai di kelas',
    group: 'cadangan',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen — Penalaran Lebih Dalam',
    description: 'Cocok untuk soal analisis & HOTS',
    group: 'cadangan',
  },
];

const DEFAULT_RELAY_ORDER: ModelId[] = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
];

const MODEL_LABEL_MAP = new Map<ModelId, string>(MODEL_CATALOG.map((m) => [m.id, m.label]));

const TECHNIQUE_LABELS: Record<TechniqueId, string> = {
  passing_bawah: 'Passing Bawah (Bola Voli)',
  passing_atas: 'Passing Atas (Bola Voli)',
  servis_bawah: 'Servis Bawah (Bola Voli)',
  servis_atas: 'Servis Atas (Bola Voli)',
  sb_passing_dalam: 'Passing Kaki Dalam (Sepak Bola)',
  sb_kontrol_bola: 'Kontrol Bola (Sepak Bola)',
  sb_menendang_punggung: 'Shooting Punggung Kaki (Sepak Bola)',
  sb_sundulan: 'Menyundul / Heading (Sepak Bola)',
};

const VALID_TECHNIQUES = new Set<string>([
  'passing_bawah',
  'passing_atas',
  'servis_bawah',
  'servis_atas',
  'sb_passing_dalam',
  'sb_kontrol_bola',
  'sb_menendang_punggung',
  'sb_sundulan',
]);
const VALID_DIFFICULTIES = new Set<string>(['mudah', 'sedang', 'sulit']);
const VALID_MODEL_MODES = new Set<string>(['auto', ...DEFAULT_RELAY_ORDER]);

// Shared Gemini SDK client (API key stays strictly server-side)
function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 45_000,
    },
  });
}

// Lightweight per-IP sliding window limiter so classroom bursts don't spam the API
const rateHits = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 20;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const history = (rateHits.get(key) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (history.length >= RATE_MAX_REQ) {
    rateHits.set(key, history);
    return false;
  }
  history.push(now);
  rateHits.set(key, history);
  return true;
}

function buildRelayQueue(mode: ModelMode): ModelId[] {
  if (mode === 'auto') return [...DEFAULT_RELAY_ORDER];
  return [mode, ...DEFAULT_RELAY_ORDER.filter((id) => id !== mode)];
}

function classifyError(err: unknown): { status: number; reason: string; retryable: boolean } {
  const e = err as { status?: number; code?: number | string; message?: string };
  const msg = String(e?.message ?? 'Kesalahan tidak diketahui');
  const lower = msg.toLowerCase();
  const httpStatus = typeof e?.status === 'number' ? e.status : typeof e?.code === 'number' ? e.code : 0;

  if (
    httpStatus === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('quota')
  ) {
    return { status: 429, reason: 'Limit kuota / antrean padat (429)', retryable: true };
  }
  if (httpStatus === 403 || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
    return { status: 403, reason: 'Kunci API tidak valid atau tidak memiliki izin', retryable: false };
  }
  if (httpStatus === 404 || lower.includes('not_found')) {
    return { status: 404, reason: 'Model sedang tidak tersedia (404)', retryable: true };
  }
  if (httpStatus === 503 || lower.includes('unavailable') || lower.includes('overloaded')) {
    return { status: 503, reason: 'Server model sedang sibuk (503)', retryable: true };
  }
  if (lower.includes('timeout') || lower.includes('aborted') || lower.includes('deadline')) {
    return { status: 504, reason: 'Waktu tunggu habis', retryable: true };
  }
  return { status: 502, reason: 'Gagal mendapatkan respons valid', retryable: true };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

interface GeneratedQuizItem {
  techniqueId: TechniqueId;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

function normalizeGeneratedQuestions(
  rawJson: string,
  requestedTech: TechniqueId | 'all',
  expectedCount: number,
): GeneratedQuizItem[] {
  const cleaned = rawJson
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed: unknown = JSON.parse(cleaned);
  const arr = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { questions?: unknown }).questions)
      ? (parsed as { questions: unknown[] }).questions
      : [];

  const result: GeneratedQuizItem[] = [];
  for (const item of arr) {
    if (typeof item !== 'object' || item === null) continue;
    const obj = item as Record<string, unknown>;
    const rawTech = String(obj.techniqueId ?? '');
    const techId: TechniqueId =
      requestedTech !== 'all'
        ? requestedTech
        : VALID_TECHNIQUES.has(rawTech)
          ? (rawTech as TechniqueId)
          : 'passing_bawah';

    const prompt = sanitizeText(obj.prompt, 420);
    const rawOptions = Array.isArray(obj.options) ? obj.options : [];
    const options = rawOptions.slice(0, 4).map((o) => sanitizeText(o, 180));
    const idxNum = Number(obj.correctIndex);
    const correctIndex = Number.isInteger(idxNum) && idxNum >= 0 && idxNum <= 3 ? idxNum : -1;
    const explanation = sanitizeText(obj.explanation, 320);

    if (!prompt || options.length !== 4 || options.some((o) => !o) || correctIndex === -1) {
      continue;
    }

    result.push({
      techniqueId: techId,
      prompt,
      options: [options[0], options[1], options[2], options[3]],
      correctIndex,
      explanation,
    });
    if (result.length >= expectedCount) break;
  }

  return result;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '64kb' }));

app.get('/api/quiz/models', (_req: Request, res: Response) => {
  res.json({
    defaultMode: 'auto',
    relayOrder: DEFAULT_RELAY_ORDER,
    models: MODEL_CATALOG,
  });
});

app.post('/api/quiz/generate', async (req: Request, res: Response) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'anon';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({
      error: 'Terlalu banyak permintaan dalam 1 menit. Tunggu sebentar lalu coba lagi.',
    });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY belum terpasang di server. Periksa panel Settings > Secrets untuk mengaktifkan generator AI.',
    });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawTech = String(body.techniqueId ?? 'all');
  const techniqueId: TechniqueId | 'all' =
    rawTech === 'all'
      ? 'all'
      : VALID_TECHNIQUES.has(rawTech)
        ? (rawTech as TechniqueId)
        : 'passing_bawah';

  const rawCount = Number(body.count ?? 5);
  const count = Number.isFinite(rawCount) ? Math.max(1, Math.min(20, Math.round(rawCount))) : 5;

  const rawDiff = String(body.difficulty ?? 'sedang');
  const difficulty: DifficultyId = VALID_DIFFICULTIES.has(rawDiff)
    ? (rawDiff as DifficultyId)
    : 'sedang';

  const rawModelMode = String(body.modelMode ?? 'auto');
  const modelMode: ModelMode = VALID_MODEL_MODES.has(rawModelMode)
    ? (rawModelMode as ModelMode)
    : 'auto';

  const topicFocus = sanitizeText(body.topicFocus, 180);
  const gradeLevel = sanitizeText(body.gradeLevel, 60) || 'Kelas 5 (Fase C)';

  const isSoccer = techniqueId !== 'all' && techniqueId.startsWith('sb_');
  const sportLabel =
    techniqueId === 'all' ? 'bola voli dan sepak bola' : isSoccer ? 'sepak bola' : 'bola voli';

  const targetDesc =
    techniqueId === 'all'
      ? 'campuran seimbang antara teknik Bola Voli (passing_bawah, passing_atas, servis_bawah, servis_atas) dan Sepak Bola (sb_passing_dalam, sb_kontrol_bola, sb_menendang_punggung, sb_sundulan)'
      : `khusus teknik ${TECHNIQUE_LABELS[techniqueId]} (techniqueId: "${techniqueId}")`;

  const difficultyDesc =
    difficulty === 'mudah'
      ? 'Mudah (konsep dasar, cocok untuk pemahaman awal siswa)'
      : difficulty === 'sulit'
        ? 'Sulit / HOTS (analisis kesalahan gerakan, sebab-akibat, dan koreksi teknik)'
        : 'Sedang (aplikasi teknik dan posisi tubuh yang benar)';

  const promptText = [
    `Buat tepat ${count} soal pilihan ganda PJOK ${sportLabel} dalam Bahasa Indonesia sesuai Kurikulum Merdeka.`,
    `Jenjang sasaran: ${gradeLevel}.`,
    `Materi teknik: ${targetDesc}.`,
    `Tingkat kesulitan: ${difficultyDesc}.`,
    topicFocus ? `Fokus tambahan dari guru: ${topicFocus}.` : '',
    'Pastikan setiap soal memiliki tepat 4 pilihan jawaban (options) yang singkat, jelas, tidak ambigu, dan hanya 1 jawaban benar (correctIndex 0-3). Sertakan explanation singkat 1 kalimat.',
  ]
    .filter(Boolean)
    .join('\n');

  const responseSchema = {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        techniqueId: {
          type: 'string',
          enum: [
            'passing_bawah',
            'passing_atas',
            'servis_bawah',
            'servis_atas',
            'sb_passing_dalam',
            'sb_kontrol_bola',
            'sb_menendang_punggung',
            'sb_sundulan',
          ],
          description: 'ID teknik PJOK (bola voli atau sepak bola).',
        },
        prompt: {
          type: 'string',
          description: 'Teks pertanyaan pilihan ganda PJOK bola voli dalam Bahasa Indonesia.',
        },
        options: {
          type: 'array',
          items: { type: 'string' },
          description: 'Tepat 4 pilihan jawaban singkat.',
        },
        correctIndex: {
          type: 'integer',
          description: 'Indeks jawaban benar (0 sampai 3).',
        },
        explanation: {
          type: 'string',
          description: 'Pembahasan singkat mengapa jawaban tersebut benar.',
        },
      },
      required: ['techniqueId', 'prompt', 'options', 'correctIndex', 'explanation'],
    },
  };

  const queue = buildRelayQueue(modelMode);
  const attempts: Array<{ model: ModelId; label: string; ok: boolean; reason?: string }> = [];
  let lastErrorStatus = 502;
  let lastErrorMessage = 'Semua model AI dalam antrean estafet gagal merespons.';

  for (let i = 0; i < queue.length; i++) {
    const model = queue[i];
    const label = MODEL_LABEL_MAP.get(model) ?? model;

    try {
      const interaction = await ai.interactions.create({
        model,
        input: promptText,
        system_instruction:
          'Anda adalah guru PJOK ahli bola voli dan sepak bola Indonesia. Keluarkan HANYA array JSON sesuai skema tanpa teks pembuka atau penutup.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: responseSchema,
        },
      });

      const outputText = interaction.output_text?.trim() ?? '';
      if (!outputText) {
        throw new Error('Respons kosong dari model');
      }

      const questions = normalizeGeneratedQuestions(outputText, techniqueId, count);
      if (questions.length === 0) {
        throw new Error('Format soal JSON tidak valid');
      }

      attempts.push({ model, label, ok: true });
      const relayedFrom = attempts
        .filter((a) => !a.ok)
        .map((a) => a.label);

      res.json({
        questions,
        usedModel: model,
        usedLabel: label,
        relayedFrom,
        attempts,
      });
      return;
    } catch (err) {
      const info = classifyError(err);
      attempts.push({ model, label, ok: false, reason: info.reason });
      lastErrorStatus = info.status;
      lastErrorMessage = info.reason;

      if (!info.retryable) {
        break;
      }

      // Small backoff before relaying to the next model
      if (i < queue.length - 1) {
        await sleep(info.status === 429 ? 250 : 100);
      }
    }
  }

  const finalMessage =
    lastErrorStatus === 403
      ? 'Kunci API Gemini ditolak atau tidak valid. Periksa pengaturan di Settings > Secrets.'
      : lastErrorStatus === 429
        ? 'Semua mesin AI dalam estafet sedang mencapai batas kuota (429). Coba lagi beberapa saat lagi atau pilih kuota berbayar di Settings > Secrets.'
        : `Estafet AI belum berhasil (${lastErrorMessage}). Silakan coba beberapa saat lagi.`;

  res.status(lastErrorStatus === 403 ? 403 : lastErrorStatus === 429 ? 429 : 502).json({
    error: finalMessage,
    attempts,
  });
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VoliTrack PJOK server listening on http://localhost:${PORT}`);
  });
}

void startServer();
