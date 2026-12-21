import { useEffect, useState } from 'react';
import { Award, CheckCircle2, ChevronRight, RotateCcw, Save, X, XCircle } from 'lucide-react';
import type { QuizQuestion, TechniqueSpec } from '../types/pjok';
import { computeGrade } from '../lib/scoreStorage';
import { QuizMediaViewer } from './QuizMediaViewer';

interface TestQuizModalProps {
  open: boolean;
  technique: TechniqueSpec;
  questions: QuizQuestion[];
  practiceScore: number;
  successCount: number;
  totalAttempts: number;
  onSaveResult: (payload: {
    studentName: string;
    className: string;
    notes: string;
    finalScore: number;
    practiceScore: number;
    quizScore: number;
    quizCorrect: number;
    quizTotal: number;
  }) => void;
  onNextStudent: () => void;
  onClose: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function TestQuizModal({
  open,
  technique,
  questions,
  practiceScore,
  successCount,
  totalAttempts,
  onSaveResult,
  onNextStudent,
  onClose,
}: TestQuizModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [studentName, setStudentName] = useState('');
  const [className, setClassName] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (open) {
      setStepIdx(0);
      setAnswers([]);
      setSelectedChoice(null);
      setStudentName('');
      setSaved(false);
    }
  }, [open, questions]);

  if (!open) return null;

  const isQuizStep = stepIdx < questions.length;
  const currentQ = isQuizStep ? questions[stepIdx] : null;
  const quizTotal = questions.length;
  const quizCorrect = questions.reduce(
    (sum, q, idx) => sum + (answers[idx] === q.correctIndex ? 1 : 0),
    0,
  );
  const quizScore = quizTotal > 0 ? Math.round((quizCorrect / quizTotal) * 100) : 100;
  const finalScore =
    quizTotal > 0 ? Math.round(practiceScore * 0.7 + quizScore * 0.3) : practiceScore;
  const grade = computeGrade(finalScore);

  const handleChooseOption = (idx: number) => {
    if (selectedChoice !== null) return;
    setSelectedChoice(idx);
    setAnswers((prev) => {
      const next = [...prev];
      next[stepIdx] = idx;
      return next;
    });
  };

  const handleNextQuestion = () => {
    setSelectedChoice(null);
    setStepIdx((prev) => prev + 1);
  };

  const handleSave = () => {
    const cleanName = studentName.trim();
    if (!cleanName) return;
    onSaveResult({
      studentName: cleanName,
      className: className.trim() || '-',
      notes: `Tes ${totalAttempts} bola (${successCount} sukses) · Kuis ${quizCorrect}/${quizTotal}`,
      finalScore,
      practiceScore,
      quizScore,
      quizCorrect,
      quizTotal,
    });
    setSaved(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kuis Kilat dan Hasil Tes"
    >
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              {isQuizStep
                ? `Kuis Kilat · Soal ${stepIdx + 1} dari ${quizTotal}`
                : 'Hasil Penilaian Akhir'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {technique.title} · Tes {totalAttempts} bola ({successCount} sukses)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {isQuizStep && currentQ ? (
          <div className="p-6 space-y-5">
            {currentQ.mediaUrl && (
              <QuizMediaViewer mediaUrl={currentQ.mediaUrl} mediaHint={currentQ.mediaHint} />
            )}

            <p className="font-display text-lg md:text-xl font-bold text-slate-900 leading-snug">
              {currentQ.prompt}
            </p>

            <div className="grid grid-cols-1 gap-2.5">
              {currentQ.options.map((opt, idx) => {
                const answered = selectedChoice !== null;
                const isSelected = selectedChoice === idx;
                const isRight = idx === currentQ.correctIndex;

                let cls =
                  'border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-[#0284C7] text-slate-900';
                if (answered) {
                  if (isRight) {
                    cls = 'border-emerald-500 bg-emerald-50 text-emerald-950';
                  } else if (isSelected) {
                    cls = 'border-red-400 bg-red-50 text-red-900';
                  } else {
                    cls = 'border-slate-200 bg-slate-50 text-slate-400';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={answered}
                    onClick={() => handleChooseOption(idx)}
                    className={`w-full min-h-[54px] px-4 py-3 rounded-xl border-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:cursor-default ${cls}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-lg bg-white border border-slate-200 font-mono text-sm font-bold flex items-center justify-center shrink-0">
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="text-sm md:text-base font-semibold">{opt}</span>
                    </div>
                    {answered && isRight && (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    )}
                    {answered && isSelected && !isRight && (
                      <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedChoice !== null && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 flex-1 min-w-[200px]">
                  <p
                    className={`text-sm font-bold ${
                      selectedChoice === currentQ.correctIndex
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {selectedChoice === currentQ.correctIndex
                      ? 'Jawaban Benar!'
                      : `Kurang tepat. Kunci jawaban: ${OPTION_LETTERS[currentQ.correctIndex]}`}
                  </p>
                  {currentQ.explanation && (
                    <p className="text-xs text-slate-600">{currentQ.explanation}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="inline-flex items-center gap-1.5 min-h-[46px] px-5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
                >
                  <span>{stepIdx + 1 < quizTotal ? 'Soal Berikutnya' : 'Lihat Nilai Akhir'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="p-6 space-y-6">
            {/* Final Score Hero */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#0B1220] text-white">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                  <Award className="w-8 h-8 text-emerald-300" />
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-300">
                    Nilai Akhir (70% Praktik + 30% Kuis)
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-4xl font-bold tabular-nums">
                      {finalScore}
                    </span>
                    <span className="text-lg font-bold text-amber-300">Predikat {grade}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-5 text-sm">
                <div className="text-center">
                  <span className="block text-[11px] text-slate-400">Praktik</span>
                  <span className="font-mono text-xl font-bold text-sky-300">
                    {practiceScore}
                  </span>
                </div>
                <div className="text-center">
                  <span className="block text-[11px] text-slate-400">
                    Kuis ({quizCorrect}/{quizTotal})
                  </span>
                  <span className="font-mono text-xl font-bold text-emerald-300">
                    {quizScore}
                  </span>
                </div>
              </div>
            </div>

            {/* Save directly to Rekap */}
            {!saved ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Nama siswa..."
                    className="sm:col-span-2 min-h-[48px] px-4 rounded-xl border border-slate-300 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  />
                  <input
                    type="text"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="Kelas (mis. 7A)"
                    className="min-h-[48px] px-4 rounded-xl border border-slate-300 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  />
                </div>
                <button
                  type="button"
                  disabled={!studentName.trim()}
                  onClick={handleSave}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-sm font-bold cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Nilai ke Rekap</span>
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>Nilai {studentName} berhasil disimpan ke Rekap!</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Latihan Bebas
              </button>
              <button
                type="button"
                onClick={onNextStudent}
                className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Tes Siswa Berikutnya</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
