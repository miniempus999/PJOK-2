import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  FileUp,
  Image as ImageIcon,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { QuizQuestion, TechniqueId } from '../types/pjok';
import {
  ALL_TECHNIQUE_SPECS,
  getDefaultTechniqueForSport,
  getTechniquesForSport,
} from '../lib/volleyballRules';
import { compressImageFileToDataUrl, resolveQuizMedia } from '../lib/quizMedia';
import { getSportBranchLabel, type BrandingConfig } from '../lib/brandingStorage';
import { AthleticBanner } from './AthleticBanner';
import { QuizMediaViewer } from './QuizMediaViewer';
import { QuizAIGeneratorPanel } from './QuizAIGeneratorPanel';
import { QuizImportPanel } from './QuizImportPanel';

interface QuizBankViewProps {
  questions: QuizQuestion[];
  branding: BrandingConfig;
  onChangeSport: (sport: 'bola_voli' | 'sepak_bola') => void;
  onOpenBranding: () => void;
  onSaveQuestion: (q: QuizQuestion) => void;
  onSaveManyQuestions: (questions: QuizQuestion[]) => void;
  onDeleteQuestion: (id: string) => void;
  onResetDefaults: () => void;
  onNotify: (msg: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function QuizBankView({
  questions,
  branding,
  onChangeSport,
  onOpenBranding,
  onSaveQuestion,
  onSaveManyQuestions,
  onDeleteQuestion,
  onResetDefaults,
  onNotify,
}: QuizBankViewProps) {
  const activeSport: 'bola_voli' | 'sepak_bola' =
    branding.activeSport === 'sepak_bola' ? 'sepak_bola' : 'bola_voli';
  const sportTechs = useMemo(() => getTechniquesForSport(activeSport), [activeSport]);
  const sportTechIds = useMemo(() => new Set(sportTechs.map((t) => t.id)), [sportTechs]);

  const [filterTech, setFilterTech] = useState<'all' | TechniqueId>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const [techniqueId, setTechniqueId] = useState<TechniqueId>(
    getDefaultTechniqueForSport(activeSport),
  );
  const [prompt, setPrompt] = useState('');
  const [options, setOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaHint, setMediaHint] = useState<'image' | 'video' | undefined>(undefined);
  const [mediaName, setMediaName] = useState('');
  const [uploading, setUploading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sportQuestions = useMemo(
    () => questions.filter((q) => sportTechIds.has(q.techniqueId)),
    [questions, sportTechIds],
  );

  const filtered = useMemo(
    () =>
      filterTech === 'all' || !sportTechIds.has(filterTech)
        ? sportQuestions
        : sportQuestions.filter((q) => q.techniqueId === filterTech),
    [sportQuestions, filterTech, sportTechIds],
  );

  const withMediaCount = useMemo(
    () =>
      sportQuestions.filter((q) => {
        const m = resolveQuizMedia(q.mediaUrl, q.mediaHint);
        return m.kind !== 'none' && m.kind !== 'invalid';
      }).length,
    [sportQuestions],
  );

  const coveredTechniques = useMemo(
    () => new Set(sportQuestions.map((q) => q.techniqueId)).size,
    [sportQuestions],
  );

  const resetForm = () => {
    setEditingId(null);
    setTechniqueId(
      filterTech === 'all' || !sportTechIds.has(filterTech)
        ? getDefaultTechniqueForSport(activeSport)
        : filterTech,
    );
    setPrompt('');
    setOptions(['', '', '', '']);
    setCorrectIndex(0);
    setExplanation('');
    setMediaUrl('');
    setMediaHint(undefined);
    setMediaName('');
  };

  const openNewForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (q: QuizQuestion) => {
    setEditingId(q.id);
    setTechniqueId(q.techniqueId);
    setPrompt(q.prompt);
    setOptions([...q.options] as [string, string, string, string]);
    setCorrectIndex(q.correctIndex);
    setExplanation(q.explanation ?? '');
    setMediaUrl(q.mediaUrl ?? '');
    setMediaHint(q.mediaHint);
    setMediaName(q.mediaName ?? '');
    setFormOpen(true);
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setUploading(true);
    try {
      if (file.type.startsWith('image/')) {
        const dataUrl = await compressImageFileToDataUrl(file, 960);
        setMediaUrl(dataUrl);
        setMediaHint('image');
        setMediaName(file.name);
        onNotify('Gambar berhasil dimuat & siap disimpan');
      } else if (file.type.startsWith('video/')) {
        const objUrl = URL.createObjectURL(file);
        setMediaUrl(objUrl);
        setMediaHint('video');
        setMediaName(file.name);
        onNotify('Video lokal siap dipakai selama sesi ini (untuk permanen gunakan link YouTube/Drive)');
      } else {
        onNotify('Pilih file gambar (JPG/PNG/WebP) atau video (MP4/WebM)');
      }
    } catch {
      onNotify('Gagal memuat file media. Coba file lain atau tempel tautan.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanPrompt = prompt.trim();
    const cleanOptions = options.map((o) => o.trim()) as [string, string, string, string];
    if (!cleanPrompt || cleanOptions.some((o) => !o)) {
      onNotify('Lengkapi pertanyaan dan keempat pilihan jawaban (A–D)');
      return;
    }

    const q: QuizQuestion = {
      id: editingId ?? `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      techniqueId,
      prompt: cleanPrompt,
      options: cleanOptions,
      correctIndex,
      explanation: explanation.trim() || undefined,
      mediaUrl: mediaUrl.trim() || undefined,
      mediaHint: mediaUrl.trim() ? mediaHint : undefined,
      mediaName: mediaUrl.trim() ? mediaName || undefined : undefined,
    };

    onSaveQuestion(q);
    setFormOpen(false);
    resetForm();
  };

  const previewResolved = resolveQuizMedia(mediaUrl, mediaHint);

  return (
    <main className="max-w-7xl mx-auto w-full px-4 md:px-8 py-6 md:py-8 space-y-6">
      <AthleticBanner
        branding={branding}
        title="Bank Soal Kuis PJOK"
        description="Kelola soal evaluasi praktik dengan foto, video YouTube/Drive, atau import Word/JSON. Dua soal otomatis tampil seusai tes."
        onOpenBranding={onOpenBranding}
        actions={
          <>
            <button
              type="button"
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Bawaan</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setImportOpen((v) => !v);
                setAiOpen(false);
                setFormOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                importOpen
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-white/10 hover:bg-white/20 border border-white/20 text-white'
              }`}
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Import Word / JSON</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAiOpen((v) => !v);
                setImportOpen(false);
                setFormOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                aiOpen
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-300/40 text-emerald-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Buat dengan AI</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAiOpen(false);
                setImportOpen(false);
                openNewForm();
              }}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] text-[#0F172A] text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Soal</span>
            </button>
          </>
        }
        bottomSlot={
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-white/15">
            <div>
              <span className="block text-[11px] font-medium text-sky-200">Total Soal ({activeSport === 'sepak_bola' ? 'Sepak Bola' : 'Voli'})</span>
              <span className="block font-mono text-2xl font-bold tabular-nums text-white mt-0.5">
                {sportQuestions.length}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-sky-200">Dilengkapi Media</span>
              <span className="block font-mono text-2xl font-bold tabular-nums text-[#FACC15] mt-0.5">
                {withMediaCount}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-sky-200">Cakupan Teknik</span>
              <span className="block font-mono text-2xl font-bold tabular-nums text-white mt-0.5">
                {coveredTechniques}/{sportTechs.length}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-sky-200">Cabang Olahraga</span>
              <span className="block font-display text-xl font-bold text-white mt-1 truncate">
                {getSportBranchLabel(branding.activeSport)}
              </span>
            </div>
          </div>
        }
      />

      {/* Word / JSON Question Importer */}
      {importOpen && (
        <QuizImportPanel
          existingQuestions={questions}
          onAddQuestions={onSaveManyQuestions}
          onClose={() => setImportOpen(false)}
          onNotify={onNotify}
        />
      )}

      {/* AI Estafet Question Generator */}
      {aiOpen && (
        <QuizAIGeneratorPanel
          onAddQuestions={onSaveManyQuestions}
          onClose={() => setAiOpen(false)}
          onNotify={onNotify}
        />
      )}

      {/* Add / Edit Form Card */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 border-t-4 border-t-[#131A4D] rounded-2xl p-5 md:p-6 space-y-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="font-display text-lg font-bold text-[#131A4D]">
              {editingId ? 'Edit Soal Kuis' : 'Tambah Soal Baru'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="Tutup form"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Teknik</label>
              <select
                value={techniqueId}
                onChange={(e) => setTechniqueId(e.target.value as TechniqueId)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#131A4D]"
              >
                {ALL_TECHNIQUE_SPECS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.sport === 'sepak_bola' ? `[Sepak Bola] ${t.title}` : `[Voli] ${t.title}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                Upload Media dari Perangkat (Opsional)
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFilePick}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 flex-1 min-h-[44px] px-4 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploading ? 'Memuat...' : 'Pilih JPG / Video Lokal'}</span>
                </button>
                {mediaUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setMediaUrl('');
                      setMediaHint(undefined);
                      setMediaName('');
                    }}
                    className="min-h-[44px] px-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                  >
                    Hapus Media
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Link2 className="w-3.5 h-3.5 text-[#131A4D]" />
              <span>Atau Tempel Link Gambar (JPG/PNG), YouTube, Google Drive, atau Video MP4</span>
            </label>
            <input
              type="text"
              value={mediaUrl.startsWith('data:') ? `[Gambar tersimpan: ${mediaName || 'foto'}]` : mediaUrl}
              readOnly={mediaUrl.startsWith('data:')}
              onChange={(e) => {
                setMediaUrl(e.target.value);
                setMediaHint(undefined);
                setMediaName('');
              }}
              placeholder="Contoh: https://youtu.be/... atau https://drive.google.com/file/d/.../view"
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#131A4D]"
            />
            {mediaUrl.startsWith('blob:') && (
              <p className="text-[11px] text-amber-700">
                Video lokal aktif selama tab ini terbuka. Agar tersimpan permanen di perangkat lain,
                gunakan link YouTube atau Google Drive (akses &quot;Siapa saja yang memiliki link&quot;).
              </p>
            )}
            {previewResolved.kind !== 'none' && (
              <div className="pt-1 max-w-md">
                <QuizMediaViewer mediaUrl={mediaUrl} mediaHint={mediaHint} compact />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Pertanyaan</label>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Misal: Amati gambar/video di atas. Kesalahan apa yang terlihat pada posisi siku?"
              className="w-full p-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#131A4D]"
            />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-700">
              Pilihan Jawaban (klik huruf untuk memilih kunci jawaban benar)
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {OPTION_LETTERS.map((letter, idx) => {
                const isCorrect = correctIndex === idx;
                return (
                  <div
                    key={letter}
                    className={`flex items-center gap-2 p-2 rounded-lg border ${
                      isCorrect
                        ? 'border-emerald-500 bg-emerald-50/70'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setCorrectIndex(idx)}
                      className={`w-9 h-9 rounded-md font-bold text-sm shrink-0 cursor-pointer transition-colors ${
                        isCorrect
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                      title={`Jadikan ${letter} kunci jawaban`}
                    >
                      {letter}
                    </button>
                    <input
                      type="text"
                      value={options[idx]}
                      onChange={(e) => {
                        const next = [...options] as [string, string, string, string];
                        next[idx] = e.target.value;
                        setOptions(next);
                      }}
                      placeholder={`Pilihan ${letter}`}
                      className="flex-1 min-h-[38px] bg-transparent text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Pembahasan Singkat (Opsional)
            </label>
            <input
              type="text"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Muncul setelah siswa memilih jawaban"
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#131A4D]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="min-h-[44px] px-4 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-6 rounded-lg bg-[#131A4D] hover:bg-[#1E2B7A] text-white text-sm font-bold cursor-pointer"
            >
              Simpan Soal
            </button>
          </div>
        </form>
      )}

      {/* Sport Switcher + Segmented Technique Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#131A4D] rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => {
              onChangeSport('bola_voli');
              setFilterTech('all');
            }}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors ${
              activeSport === 'bola_voli'
                ? 'bg-[#FACC15] text-[#0F172A]'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            Bola Voli
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeSport('sepak_bola');
              setFilterTech('all');
            }}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors ${
              activeSport === 'sepak_bola'
                ? 'bg-[#FACC15] text-[#0F172A]'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            Sepak Bola
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl overflow-x-auto no-scrollbar max-w-full">
          <button
            type="button"
            onClick={() => setFilterTech('all')}
            className={`min-h-[38px] px-4 rounded-lg text-sm font-bold cursor-pointer whitespace-nowrap transition-colors ${
              filterTech === 'all'
                ? 'bg-[#131A4D] text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/70'
            }`}
          >
            Semua ({sportQuestions.length})
          </button>
          {sportTechs.map((t) => {
            const count = sportQuestions.filter((q) => q.techniqueId === t.id).length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTech(t.id)}
                className={`min-h-[38px] px-4 rounded-lg text-sm font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  filterTech === t.id
                    ? 'bg-[#131A4D] text-white shadow-sm'
                    : 'text-slate-700 hover:bg-white/70'
                }`}
              >
                {t.shortTitle} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Athletic Question Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl py-14 px-6 text-center space-y-2">
          <p className="font-display text-lg font-bold text-[#131A4D]">
            Belum ada soal pada filter ini
          </p>
          <p className="text-sm text-slate-600">
            Klik <strong>Tambah Soal</strong> atau <strong>Buat dengan AI</strong> untuk mengisi bank soal.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((q, index) => {
            const spec = ALL_TECHNIQUE_SPECS.find((t) => t.id === q.techniqueId);
            const media = resolveQuizMedia(q.mediaUrl, q.mediaHint);
            const orderNum = String(index + 1).padStart(2, '0');
            return (
              <article
                key={q.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:border-[#131A4D]/40 transition-colors shadow-sm"
              >
                {/* Thin sporty top bar */}
                <div className="flex items-center justify-between gap-3 px-5 py-3 bg-slate-50 border-b border-slate-200">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-600 min-w-0">
                    <span className="font-mono font-bold text-[#131A4D] tabular-nums">
                      {orderNum}.
                    </span>
                    <span className="text-[#131A4D] font-bold">
                      {spec?.shortTitle ?? q.techniqueId}
                    </span>
                    {media.kind !== 'none' && media.kind !== 'invalid' && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          {media.kind === 'image' ? (
                            <ImageIcon className="w-3.5 h-3.5" />
                          ) : (
                            <Video className="w-3.5 h-3.5" />
                          )}
                          <span>{media.label}</span>
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(q)}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-[#131A4D] hover:bg-slate-200 cursor-pointer"
                      aria-label="Edit soal"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteQuestion(q.id)}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label="Hapus soal"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-5 flex flex-col gap-3.5 flex-1">
                  {media.kind !== 'none' && (
                    <QuizMediaViewer mediaUrl={q.mediaUrl} mediaHint={q.mediaHint} compact />
                  )}

                  <h3 className="text-[15px] font-bold text-slate-900 leading-snug">
                    {q.prompt}
                  </h3>

                  <ul className="space-y-1.5 text-xs md:text-[13px] mt-auto">
                    {q.options.map((opt, idx) => {
                      const isCorrect = idx === q.correctIndex;
                      return (
                        <li
                          key={idx}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg ${
                            isCorrect
                              ? 'bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200'
                              : 'text-slate-700 bg-slate-50'
                          }`}
                        >
                          <span className="flex items-start gap-2 min-w-0">
                            <span className="font-mono font-bold shrink-0">
                              {OPTION_LETTERS[idx]}.
                            </span>
                            <span className="leading-snug">{opt}</span>
                          </span>
                          {isCorrect && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Kunci</span>
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {q.explanation && (
                    <p className="text-xs text-slate-600 pt-2 border-t border-slate-100 leading-relaxed">
                      <span className="font-bold text-[#131A4D]">Pembahasan: </span>
                      {q.explanation}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
