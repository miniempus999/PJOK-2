import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cpu,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { QuizQuestion, TechniqueId } from '../types/pjok';
import { ALL_TECHNIQUE_SPECS } from '../lib/volleyballRules';

interface QuizAIGeneratorPanelProps {
  onAddQuestions: (questions: QuizQuestion[]) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type AIModelMode =
  | 'auto'
  | 'gemini-helium'
  | 'gemini-3-flash-preview'
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-pro-preview'
  | 'gemini-3.5-flash-lite'
  | 'gemini-2.5-flash'
  | 'gemini-2.5-flash-lite'
  | 'gemini-2.5-pro';
type DifficultyId = 'mudah' | 'sedang' | 'sulit';

interface AttemptInfo {
  model: string;
  label: string;
  ok: boolean;
  reason?: string;
}

interface GeneratedDraft extends Omit<QuizQuestion, 'id'> {
  tempId: string;
  selected: boolean;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function QuizAIGeneratorPanel({
  onAddQuestions,
  onClose,
  onNotify,
}: QuizAIGeneratorPanelProps) {
  const [modelMode, setModelMode] = useState<AIModelMode>('auto');
  const [techniqueId, setTechniqueId] = useState<'all' | TechniqueId>('all');
  const [countInput, setCountInput] = useState('5');
  const [difficulty, setDifficulty] = useState<DifficultyId>('sedang');
  const [gradeLevel, setGradeLevel] = useState('Kelas 5 (Fase C)');
  const [topicFocus, setTopicFocus] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorAttempts, setErrorAttempts] = useState<AttemptInfo[]>([]);

  const [drafts, setDrafts] = useState<GeneratedDraft[]>([]);
  const [usedLabel, setUsedLabel] = useState<string | null>(null);
  const [relayedFrom, setRelayedFrom] = useState<string[]>([]);

  const handleGenerate = async () => {
    setLoading(true);
    setErrorMsg(null);
    setErrorAttempts([]);
    setUsedLabel(null);
    setRelayedFrom([]);

    const parsedCount = parseInt(countInput, 10);
    const safeCount = Number.isFinite(parsedCount)
      ? Math.max(1, Math.min(20, parsedCount))
      : 5;
    setCountInput(String(safeCount));

    try {
      const resp = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelMode,
          techniqueId,
          count: safeCount,
          difficulty,
          gradeLevel,
          topicFocus,
        }),
      });

      const data = (await resp.json()) as {
        questions?: Array<Omit<QuizQuestion, 'id'>>;
        usedLabel?: string;
        relayedFrom?: string[];
        attempts?: AttemptInfo[];
        error?: string;
      };

      if (!resp.ok || !Array.isArray(data.questions)) {
        setErrorMsg(data.error || 'Gagal membuat soal otomatis. Coba lagi.');
        setErrorAttempts(Array.isArray(data.attempts) ? data.attempts : []);
        return;
      }

      const nextDrafts: GeneratedDraft[] = data.questions.map((q, idx) => ({
        ...q,
        tempId: `draft-${Date.now()}-${idx}`,
        selected: true,
      }));
      setDrafts(nextDrafts);
      setUsedLabel(data.usedLabel ?? 'Gemini AI');
      setRelayedFrom(Array.isArray(data.relayedFrom) ? data.relayedFrom : []);
      onNotify(`${nextDrafts.length} soal berhasil dibuat otomatis!`);
    } catch {
      setErrorMsg('Koneksi ke server AI terputus. Periksa jaringan lalu coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const toggleDraft = (tempId: string) => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, selected: !d.selected } : d)),
    );
  };

  const selectedCount = drafts.filter((d) => d.selected).length;

  const handleSaveSelected = () => {
    const picked = drafts.filter((d) => d.selected);
    if (picked.length === 0) return;

    const now = Date.now();
    const toSave: QuizQuestion[] = picked.map((d, idx) => ({
      id: `ai-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      techniqueId: d.techniqueId,
      prompt: d.prompt,
      options: d.options,
      correctIndex: d.correctIndex,
      explanation: d.explanation,
    }));

    onAddQuestions(toSave);
    setDrafts([]);
    setUsedLabel(null);
    setRelayedFrom([]);
    onClose();
  };

  return (
    <section className="bg-white border border-sky-200 rounded-xl p-5 md:p-6 space-y-5 shadow-sm">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
            <Cpu className="w-5 h-5 text-[#0284C7]" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Mesin AI Pembuat Soal (Estafet Anti-Limit)
            </h2>
            <p className="text-xs md:text-sm text-slate-600 mt-0.5">
              Sistem otomatis berpindah ke model cadangan jika salah satu sedang mencapai batas kuota
              atau padat dipakai bersamaan.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          aria-label="Tutup panel AI"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Model relay selector */}
      <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-4">
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Pilih Mesin / Model AI
        </label>
        <select
          value={modelMode}
          onChange={(e) => setModelMode(e.target.value as AIModelMode)}
          className="w-full min-h-[46px] px-3.5 rounded-lg border border-sky-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
        >
          <option value="auto">
            Otomatis Estafet Anti-Limit — 8 Model (Rekomendasi)
          </option>
          <optgroup label="Google Gemini — Seri Terbaru &amp; Preview">
            <option value="gemini-helium">
              Gemini Helium (Flash) — Generasi Terbaru Cepat
            </option>
            <option value="gemini-3-flash-preview">
              Gemini 3 Flash Preview — Cepat &amp; Akurat
            </option>
            <option value="gemini-4-hydrogen">
              Gemini 4 Hydrogen — Penalaran Seimbang
            </option>
            <option value="gemini-3.1-pro-preview">
              Gemini 3.1 Pro Preview [UJI COBA] — Penalaran Tinggi
            </option>
          </optgroup>
          <optgroup label="Google Gemini — Seri Stabil &amp; Hemat Kuota Free">
            <option value="gemini-3.5-flash-lite">
              Gemini 3.5 Flash-Lite — Super Ringan &amp; Kuota Besar
            </option>
            <option value="gemini-2.5-flash">
              Gemini 2.5 Flash — Standar Kurikulum Merdeka (Disarankan)
            </option>
            <option value="gemini-2.5-flash-lite">
              Gemini 2.5 Flash-Lite — Cadangan Ringan
            </option>
            <option value="gemini-2.5-pro">
              Gemini 2.5 Pro [UJI COBA] — Kualitas Maksimal (Limit Ketat)
            </option>
          </optgroup>
        </select>
        <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-900">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            {modelMode === 'auto'
              ? 'Mode Otomatis Aktif: Server menjalankan estafet 8 model Gemini (Helium → 3.5 Flash-Lite → 2.5 Flash → 2.5 Flash-Lite → 3 Flash Preview → 4 Hydrogen → 3.1 Pro → 2.5 Pro) agar bebas antrean & limit.'
              : 'Estafet Tetap Aktif: Jika model pilihan sedang sibuk atau limit, server otomatis mengalihkan ke 7 model cadangan berikutnya.'}
          </span>
        </div>
      </div>

      {/* Generation parameters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">Teknik PJOK</label>
          <select
            value={techniqueId}
            onChange={(e) => setTechniqueId(e.target.value as 'all' | TechniqueId)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="all">Semua Teknik (Campuran)</option>
            {ALL_TECHNIQUE_SPECS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.sport === 'sepak_bola' ? `[Sepak Bola] ${t.title}` : `[Voli] ${t.title}`}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">Jumlah Soal (1–20)</label>
          <input
            type="number"
            min={1}
            max={20}
            step={1}
            inputMode="numeric"
            value={countInput}
            onChange={(e) => setCountInput(e.target.value)}
            onBlur={() => {
              const n = parseInt(countInput, 10);
              const clamped = Number.isFinite(n) ? Math.max(1, Math.min(20, n)) : 5;
              setCountInput(String(clamped));
            }}
            placeholder="Misal: 5"
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">Tingkat Kesulitan</label>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as DifficultyId)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="mudah">Mudah (Pemahaman Dasar)</option>
            <option value="sedang">Sedang (Aplikasi Teknik)</option>
            <option value="sulit">Sulit (Analisis / HOTS)</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">Jenjang Kelas (Fase A–C)</label>
          <select
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="Kelas 1 (Fase A)">Kelas 1 (Fase A)</option>
            <option value="Kelas 2 (Fase A)">Kelas 2 (Fase A)</option>
            <option value="Kelas 3 (Fase B)">Kelas 3 (Fase B)</option>
            <option value="Kelas 4 (Fase B)">Kelas 4 (Fase B)</option>
            <option value="Kelas 5 (Fase C)">Kelas 5 (Fase C)</option>
            <option value="Kelas 6 (Fase C)">Kelas 6 (Fase C)</option>
          </select>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={topicFocus}
          onChange={(e) => setTopicFocus(e.target.value)}
          maxLength={180}
          placeholder="Fokus opsional: misal kesalahan siku menekuk, tumpuan kaki, atau perkenaan bola..."
          className="flex-1 min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
        />
        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white text-sm font-bold cursor-pointer whitespace-nowrap"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Menjalankan Estafet...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Generate Soal Otomatis</span>
            </>
          )}
        </button>
      </div>

      {/* Error state */}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-2 text-sm text-red-800">
          <div className="flex items-start gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          {errorAttempts.length > 0 && (
            <ul className="pl-6 space-y-1 text-xs text-red-700 list-disc">
              {errorAttempts.map((a, idx) => (
                <li key={idx}>
                  {a.label}: {a.reason ?? 'gagal'}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Generated drafts preview */}
      {drafts.length > 0 && (
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs md:text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Berhasil dibuat oleh {usedLabel}</span>
                {relayedFrom.length > 0 && (
                  <span className="block text-[11px] text-emerald-700 mt-0.5">
                    Estafet otomatis aktif: mengalihkan dari {relayedFrom.join(' → ')}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveSelected}
              disabled={selectedCount === 0}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-sm font-bold cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              <span>Tambahkan ke Bank Soal ({selectedCount})</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {drafts.map((d) => {
              const spec = ALL_TECHNIQUE_SPECS.find((t) => t.id === d.techniqueId);
              return (
                <article
                  key={d.tempId}
                  onClick={() => toggleDraft(d.tempId)}
                  className={`rounded-xl border p-4 space-y-2.5 cursor-pointer transition-colors ${
                    d.selected
                      ? 'border-[#0284C7] bg-sky-50/35'
                      : 'border-slate-200 bg-slate-50/60 opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-white border border-sky-200 text-[#0284C7] text-xs font-semibold">
                      {spec?.shortTitle ?? d.techniqueId}
                    </span>
                    <input
                      type="checkbox"
                      checked={d.selected}
                      onChange={() => toggleDraft(d.tempId)}
                      onClick={(e) => e.stopPropagation()}
                      className="w-4 h-4 accent-[#0284C7] cursor-pointer"
                      aria-label="Pilih soal"
                    />
                  </div>
                  <p className="text-sm font-bold text-slate-900 leading-snug">{d.prompt}</p>
                  <ul className="space-y-1 text-xs">
                    {d.options.map((opt, idx) => (
                      <li
                        key={idx}
                        className={`px-2 py-1 rounded ${
                          idx === d.correctIndex
                            ? 'bg-emerald-100/80 text-emerald-900 font-semibold'
                            : 'text-slate-600'
                        }`}
                      >
                        <span className="font-mono font-bold mr-1">{OPTION_LETTERS[idx]}.</span>
                        {opt}
                      </li>
                    ))}
                  </ul>
                  {d.explanation && (
                    <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                      {d.explanation}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
