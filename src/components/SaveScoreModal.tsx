import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { TechniqueSpec } from '../types/pjok';
import { computeGrade } from '../lib/scoreStorage';

interface SaveScoreModalProps {
  open: boolean;
  onClose: () => void;
  technique: TechniqueSpec;
  averageScore: number;
  bestScore: number;
  validReps: number;
  holdSeconds: number;
  defaultNotes: string;
  onSave: (payload: { studentName: string; className: string; notes: string }) => void;
}

export function SaveScoreModal({
  open,
  onClose,
  technique,
  averageScore,
  bestScore,
  validReps,
  holdSeconds,
  defaultNotes,
  onSave,
}: SaveScoreModalProps) {
  const [studentName, setStudentName] = useState('');
  const [className, setClassName] = useState('');
  const [notes, setNotes] = useState(defaultNotes);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setNotes(defaultNotes);
      setError('');
    }
  }, [open, defaultNotes]);

  if (!open) return null;

  const finalScore = averageScore > 0 ? averageScore : bestScore;
  const grade = computeGrade(finalScore);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setError('Masukkan nama siswa terlebih dahulu.');
      return;
    }
    setError('');
    onSave({
      studentName: studentName.trim(),
      className: className.trim() || '-',
      notes: notes.trim(),
    });
    setStudentName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-score-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="save-score-title" className="font-display text-xl font-bold text-slate-900">
            Simpan Hasil Penilaian Siswa
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Session summary strip */}
          <div className="grid grid-cols-4 gap-3 pb-4 border-b border-slate-100 text-center">
            <div>
              <span className="block text-xs text-slate-500">Teknik</span>
              <span className="block text-sm font-semibold text-slate-900 mt-0.5 truncate">
                {technique.shortTitle}
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Rata-rata</span>
              <span className="block font-mono text-lg font-bold tabular-nums text-slate-900">
                {finalScore}
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Predikat</span>
              <span className="block font-display text-lg font-bold text-[#0284C7]">{grade}</span>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Repetisi</span>
              <span className="block font-mono text-lg font-bold tabular-nums text-slate-900">
                {validReps}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="student-name" className="block text-sm font-semibold text-slate-900">
                Nama Siswa
              </label>
              <input
                id="student-name"
                type="text"
                value={studentName}
                onChange={(e) => {
                  setStudentName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Contoh: Budi Santoso"
                className="w-full min-h-[48px] px-3.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="student-class" className="block text-sm font-semibold text-slate-900">
                Kelas
              </label>
              <input
                id="student-class"
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Contoh: VIII A"
                className="w-full min-h-[48px] px-3.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="student-notes" className="block text-sm font-semibold text-slate-900">
              Catatan Koreksi Guru
            </label>
            <textarea
              id="student-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={`Durasi tahan ideal ${holdSeconds.toFixed(1)} detik.`}
              className="w-full p-3.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>

          {error && <p className="text-sm font-medium text-red-600">{error}</p>}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-5 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[46px] px-6 rounded-lg text-sm font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors cursor-pointer"
          >
            Simpan ke Rekap
          </button>
        </div>
      </form>
    </div>
  );
}
