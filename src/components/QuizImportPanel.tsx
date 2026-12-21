import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileJson,
  FileText,
  Upload,
  X,
} from 'lucide-react';
import type { QuizQuestion, TechniqueId } from '../types/pjok';
import { ALL_TECHNIQUE_SPECS } from '../lib/volleyballRules';
import {
  downloadDraftsAsJson,
  downloadJsonTemplate,
  exportQuestionsToJson,
  parseQuestionsFromDocxFile,
  parseQuestionsFromJson,
  parseQuestionsFromText,
  type ImportDefaultTechnique,
  type ParsedQuizDraft,
} from '../lib/quizImportExport';

interface QuizImportPanelProps {
  existingQuestions: QuizQuestion[];
  onAddQuestions: (questions: QuizQuestion[]) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function QuizImportPanel({
  existingQuestions,
  onAddQuestions,
  onClose,
  onNotify,
}: QuizImportPanelProps) {
  const [defaultTech, setDefaultTech] = useState<ImportDefaultTechnique>('auto');
  const [pasteText, setPasteText] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ParsedQuizDraft[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setLoading(true);
    setErrorMsg(null);
    setDrafts([]);
    setSourceLabel(file.name);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.json')) {
        const text = await file.text();
        const res = parseQuestionsFromJson(text, defaultTech);
        if (res.error) setErrorMsg(res.error);
        else setDrafts(res.drafts);
      } else if (lower.endsWith('.docx')) {
        const res = await parseQuestionsFromDocxFile(file, defaultTech);
        if (res.error) setErrorMsg(res.error);
        else setDrafts(res.drafts);
      } else if (lower.endsWith('.txt')) {
        const text = await file.text();
        const res = parseQuestionsFromText(text, defaultTech);
        if (res.error) setErrorMsg(res.error);
        else setDrafts(res.drafts);
      } else if (lower.endsWith('.doc')) {
        setErrorMsg(
          'Format Word lama (.doc) perlu disimpan ulang sebagai .docx di Microsoft Word atau Google Docs, lalu upload kembali.',
        );
      } else {
        setErrorMsg('Pilih file berformat .docx (Word), .json, atau .txt.');
      }
    } catch {
      setErrorMsg('Gagal membaca file. Pastikan file tidak rusak atau terkunci password.');
    } finally {
      setLoading(false);
    }
  };

  const handleParsePaste = () => {
    setErrorMsg(null);
    setDrafts([]);
    setSourceLabel('Teks tempel');
    const trimmed = pasteText.trim();
    if (!trimmed) {
      setErrorMsg('Tempel teks soal beserta kunci jawaban terlebih dahulu.');
      return;
    }
    const res =
      trimmed.startsWith('[') || trimmed.startsWith('{')
        ? parseQuestionsFromJson(trimmed, defaultTech)
        : parseQuestionsFromText(trimmed, defaultTech);
    if (res.error) setErrorMsg(res.error);
    else setDrafts(res.drafts);
  };

  const updateDraftKey = (tempId: string, keyIdx: number) => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.tempId === tempId ? { ...d, correctIndex: keyIdx, missingKey: false } : d,
      ),
    );
  };

  const updateDraftTech = (tempId: string, techId: TechniqueId) => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, techniqueId: techId } : d)),
    );
  };

  const toggleDraft = (tempId: string) => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, selected: !d.selected } : d)),
    );
  };

  const selectedCount = drafts.filter((d) => d.selected).length;

  const handleImport = () => {
    const picked = drafts.filter((d) => d.selected);
    if (picked.length === 0) return;

    const now = Date.now();
    const toSave: QuizQuestion[] = picked.map((d, idx) => ({
      id: `imp-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      techniqueId: d.techniqueId,
      prompt: d.prompt,
      options: d.options,
      correctIndex: d.correctIndex,
      explanation: d.explanation,
      mediaUrl: d.mediaUrl,
    }));

    onAddQuestions(toSave);
    onNotify(`${toSave.length} soal berhasil diimport ke Bank Soal!`);
    setDrafts([]);
    setPasteText('');
    onClose();
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-5 shadow-sm">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-amber-700" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Import Soal dari Word (.docx) atau JSON + Kunci Jawaban
            </h2>
            <p className="text-xs md:text-sm text-slate-600 mt-0.5">
              Unggah file soal langsung di browser tanpa mengirim dokumen ke server. Kunci jawaban
              bisa ditulis <span className="font-semibold">Kunci: B</span> atau tanda bintang{' '}
              <span className="font-semibold">*</span> di akhir pilihan yang benar.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          aria-label="Tutup panel import"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Top row: default technique + template/export actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">
            Teknik Default (untuk soal campuran)
          </label>
          <select
            value={defaultTech}
            onChange={(e) => setDefaultTech(e.target.value as ImportDefaultTechnique)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="auto">
              Semua Teknik Dasar — Deteksi Otomatis (Rekomendasi)
            </option>
            {ALL_TECHNIQUE_SPECS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.sport === 'sepak_bola' ? `[Sepak Bola] ${t.title}` : `[Voli] ${t.title}`}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadJsonTemplate}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <FileJson className="w-4 h-4 text-[#0284C7]" />
            <span>Template JSON</span>
          </button>
          <button
            type="button"
            onClick={() => exportQuestionsToJson(existingQuestions)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            <span>Ekspor Bank (.json)</span>
          </button>
        </div>
      </div>

      {/* Upload box */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 p-4 rounded-xl border border-dashed border-sky-300 bg-sky-50/50">
        <input
          ref={fileInputRef}
          type="file"
          accept=".docx,.json,.txt,.doc"
          onChange={handleFilePick}
          className="hidden"
        />
        <button
          type="button"
          disabled={loading}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-55 text-white text-sm font-bold cursor-pointer whitespace-nowrap"
        >
          <Upload className="w-4 h-4" />
          <span>{loading ? 'Membaca file...' : 'Pilih File Word (.docx) / JSON'}</span>
        </button>
        <p className="text-xs text-slate-600 leading-relaxed">
          Mendukung format <strong>.docx</strong> (Word), <strong>.json</strong>, dan{' '}
          <strong>.txt</strong>. Mendukung baris opsional <code>Pembahasan:</code>,{' '}
          <code>Media:</code> (link JPG/YouTube/Drive), dan <code>Teknik:</code>.
        </p>
      </div>

      {/* Or paste text directly from Word / Google Docs */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-700">
          Atau Tempel Teks Soal Langsung (Contoh Format):
        </label>
        <textarea
          rows={5}
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          placeholder={`1. Bagian lengan yang tepat untuk passing bawah adalah...\nA. Telapak tangan\nB. Lengan bawah di atas pergelangan\nC. Siku ditekuk\nD. Ujung jari\nKunci: B\nPembahasan: Pantulan rata dan stabil.\nTeknik: Passing Bawah`}
          className="w-full p-3 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
        />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleParsePaste}
            className="min-h-[42px] px-5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            Baca &amp; Pratinjau Soal
          </button>
        </div>
      </div>

      {/* Error feedback */}
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs md:text-sm font-medium text-red-800">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Preview list with interactive key confirmation */}
      {drafts.length > 0 && (
        <div className="space-y-4 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-semibold text-slate-900">
              Terbaca <span className="text-[#0284C7]">{drafts.length} soal</span>
              {sourceLabel ? ` dari ${sourceLabel}` : ''}. Periksa teknik &amp; klik huruf A–D
              untuk kunci jawaban.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => {
                  const picked = drafts.filter((d) => d.selected);
                  downloadDraftsAsJson(picked, sourceLabel);
                  onNotify(`${picked.length} soal berhasil diubah & diunduh ke .json`);
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 disabled:opacity-45 text-[#0284C7] text-xs md:text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                <FileJson className="w-4 h-4" />
                <span>Unduh Jadi JSON ({selectedCount})</span>
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={selectedCount === 0}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                <span>Import ke Bank Soal ({selectedCount})</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {drafts.map((d) => (
                <article
                  key={d.tempId}
                  className={`rounded-xl border p-4 space-y-2.5 transition-colors ${
                    d.selected
                      ? 'border-[#0284C7] bg-sky-50/25'
                      : 'border-slate-200 bg-slate-50/60 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <select
                        value={d.techniqueId}
                        onChange={(e) => updateDraftTech(d.tempId, e.target.value as TechniqueId)}
                        className="px-2 py-1 rounded bg-white border border-sky-200 text-[#0284C7] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                        aria-label="Pilih teknik soal"
                      >
                        {ALL_TECHNIQUE_SPECS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.shortTitle}
                          </option>
                        ))}
                      </select>
                      {d.missingKey && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-semibold">
                          Pilih kunci!
                        </span>
                      )}
                    </div>
                    <input
                      type="checkbox"
                      checked={d.selected}
                      onChange={() => toggleDraft(d.tempId)}
                      className="w-4 h-4 accent-[#0284C7] cursor-pointer"
                      aria-label="Pilih soal"
                    />
                  </div>

                  <p className="text-sm font-bold text-slate-900 leading-snug">{d.prompt}</p>

                  <div className="space-y-1.5 text-xs">
                    {d.options.map((opt, idx) => {
                      const active = d.correctIndex === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => updateDraftKey(d.tempId, idx)}
                          className={`w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-md border cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 inline-flex items-center justify-center rounded font-mono font-bold text-[11px] shrink-0 ${
                              active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  {d.explanation && (
                    <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                      Pembahasan: {d.explanation}
                    </p>
                  )}
                </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
