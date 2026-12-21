import { useMemo, useState } from 'react';
import { Award, Download, Search, Trash2, Trophy } from 'lucide-react';
import type { StudentScoreRecord, TechniqueId } from '../types/pjok';
import { exportRecordsToCsv } from '../lib/scoreStorage';
import { getTechniquesForSport } from '../lib/volleyballRules';
import { getSportBranchLabel, type BrandingConfig } from '../lib/brandingStorage';
import { AthleticBanner } from './AthleticBanner';

interface ScoresViewProps {
  records: StudentScoreRecord[];
  branding: BrandingConfig;
  onChangeSport: (sport: 'bola_voli' | 'sepak_bola') => void;
  onOpenBranding: () => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
}

export function ScoresView({
  records,
  branding,
  onChangeSport,
  onOpenBranding,
  onDeleteRecord,
  onClearAll,
}: ScoresViewProps) {
  const activeSport: 'bola_voli' | 'sepak_bola' =
    branding.activeSport === 'sepak_bola' ? 'sepak_bola' : 'bola_voli';
  const sportTechs = useMemo(() => getTechniquesForSport(activeSport), [activeSport]);
  const sportTechIds = useMemo(() => new Set(sportTechs.map((t) => t.id)), [sportTechs]);

  const [query, setQuery] = useState('');
  const [filterTech, setFilterTech] = useState<'all' | TechniqueId>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      const matchSport = sportTechIds.has(r.techniqueId);
      const matchTech =
        filterTech === 'all' || !sportTechIds.has(filterTech) || r.techniqueId === filterTech;
      const matchQuery =
        !q ||
        r.studentName.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q) ||
        r.techniqueTitle.toLowerCase().includes(q);
      return matchSport && matchTech && matchQuery;
    });
  }, [records, query, filterTech, sportTechIds]);

  const stats = useMemo(() => {
    if (filtered.length === 0) return { count: 0, avg: 0, best: 0, reps: 0, topName: '' };
    const avg = Math.round(
      filtered.reduce((s, r) => s + r.averageScore, 0) / filtered.length,
    );
    const topRecord = filtered.reduce((bestRec, r) =>
      r.bestScore > bestRec.bestScore ? r : bestRec,
    );
    const reps = filtered.reduce((s, r) => s + r.validReps, 0);
    return {
      count: filtered.length,
      avg,
      best: topRecord.bestScore,
      reps,
      topName: topRecord.studentName,
    };
  }, [filtered]);

  const sportLabel = getSportBranchLabel(branding.activeSport);

  return (
    <main className="max-w-7xl mx-auto w-full px-4 md:px-8 py-6 md:py-8 space-y-6">
      <AthleticBanner
        branding={branding}
        title={`Rekap Nilai ${sportLabel}`}
        description="Papan skor penilaian siswa tersimpan aman di perangkat ini dan siap diunduh ke CSV untuk Excel atau Google Sheets."
        onOpenBranding={onOpenBranding}
        actions={
          <>
            {records.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="min-h-[42px] px-3.5 rounded-lg bg-white/10 hover:bg-rose-600 border border-white/20 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Hapus Semua
              </button>
            )}
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportRecordsToCsv(filtered)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-45 text-[#0F172A] text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Unduh CSV</span>
            </button>
          </>
        }
        bottomSlot={
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-white/15">
            <div>
              <span className="block text-[11px] font-medium text-sky-200">Total Penilaian</span>
              <span className="block font-mono text-3xl font-bold tabular-nums text-white mt-0.5">
                {stats.count}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-sky-200">Rata-rata Kelas</span>
              <span className="block font-mono text-3xl font-bold tabular-nums text-white mt-0.5">
                {stats.count > 0 ? stats.avg : '--'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-sky-200">Skor Tertinggi</span>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="font-mono text-3xl font-bold tabular-nums text-[#FACC15]">
                  {stats.count > 0 ? stats.best : '--'}
                </span>
                {stats.topName && (
                  <span className="text-xs font-semibold text-white/85 truncate max-w-[120px]">
                    {stats.topName}
                  </span>
                )}
              </div>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-sky-200">Repetisi Ideal</span>
              <span className="block font-mono text-3xl font-bold tabular-nums text-emerald-300 mt-0.5">
                {stats.reps}
              </span>
            </div>
          </div>
        }
      />

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama siswa, kelas, atau teknik..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#131A4D]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <div className="flex items-center gap-1 p-1 bg-[#131A4D] rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => {
                onChangeSport('bola_voli');
                setFilterTech('all');
              }}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap ${
                activeSport === 'bola_voli'
                  ? 'bg-[#FACC15] text-[#0F172A]'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              Voli
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeSport('sepak_bola');
                setFilterTech('all');
              }}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap ${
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
              Semua
            </button>
            {sportTechs.map((t) => (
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
                {t.shortTitle}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Arena Scoreboard Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#131A4D]/8 flex items-center justify-center">
              <Trophy className="w-7 h-7 text-[#131A4D]" />
            </div>
            <p className="font-display text-lg font-bold text-[#131A4D]">
              {records.length === 0
                ? 'Belum ada nilai siswa yang disimpan'
                : 'Tidak ada data yang cocok'}
            </p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              {records.length === 0
                ? 'Selesaikan sesi latihan atau tes 5 bola, lalu tekan tombol Simpan Skor di kanan atas.'
                : 'Ubah kata kunci pencarian atau pilih tab teknik lainnya.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#131A4D] text-white text-xs font-bold tracking-wide">
                  <th className="py-3.5 px-5">#</th>
                  <th className="py-3.5 px-4">Siswa</th>
                  <th className="py-3.5 px-4">Kelas</th>
                  <th className="py-3.5 px-4">Teknik</th>
                  <th className="py-3.5 px-4 text-right">Nilai Akhir</th>
                  <th className="py-3.5 px-4 text-right">Praktik</th>
                  <th className="py-3.5 px-4 text-right">Kuis</th>
                  <th className="py-3.5 px-4 text-center">Predikat</th>
                  <th className="py-3.5 px-4 text-right">Repetisi</th>
                  <th className="py-3.5 px-4">Catatan</th>
                  <th className="py-3.5 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((r, idx) => {
                  const isTop = stats.count > 0 && r.bestScore === stats.best && r.bestScore >= 85;
                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono text-xs font-bold text-slate-500 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="flex items-center gap-1.5 font-bold text-slate-900">
                          {isTop && <Award className="w-4 h-4 text-amber-500 shrink-0" />}
                          <span>{r.studentName}</span>
                        </span>
                        <span className="block text-xs text-slate-500">
                          {new Date(r.createdAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-700">{r.className}</td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {r.techniqueTitle}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-base font-bold tabular-nums text-[#131A4D]">
                        {r.averageScore}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600">
                        {r.practiceScore ?? r.averageScore}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {r.quizScore !== undefined ? r.quizScore : '-'}
                      </td>
                      <td className="py-3.5 px-4 text-center font-display font-bold text-[#131A4D]">
                        {r.grade}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {r.validReps}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 max-w-[220px] truncate">
                        {r.notes || '-'}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(r.id)}
                          aria-label={`Hapus nilai ${r.studentName}`}
                          className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
