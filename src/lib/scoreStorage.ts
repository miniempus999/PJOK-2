import type { StudentScoreRecord } from '../types/pjok';

const STORAGE_KEY = 'volitrack_pjok_scores_v1';

export function computeGrade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  return 'D';
}

export function loadScoreRecords(): StudentScoreRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveScoreRecords(records: StudentScoreRecord[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

export function exportRecordsToCsv(records: StudentScoreRecord[]) {
  const headers = [
    'Tanggal',
    'Nama Siswa',
    'Kelas',
    'Teknik',
    'Nilai Akhir',
    'Nilai Praktik',
    'Nilai Kuis',
    'Skor Terbaik',
    'Predikat',
    'Repetisi Ideal',
    'Durasi Tahan (dtk)',
    'Catatan',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) => [
    new Date(r.createdAt).toLocaleString('id-ID'),
    r.studentName,
    r.className,
    r.techniqueTitle,
    r.averageScore,
    r.practiceScore ?? r.averageScore,
    r.quizScore !== undefined ? r.quizScore : '-',
    r.bestScore,
    r.grade,
    r.validReps,
    r.holdSeconds.toFixed(1),
    r.notes,
  ]);

  // Prefix UTF-8 BOM so Microsoft Excel reads Indonesian accents/columns cleanly
  const csv =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.download = `rekap-voli-pjok-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
