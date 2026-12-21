import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { MetricStatus, TechniqueEvaluation, TechniqueSpec } from '../types/pjok';

interface FeedbackDeckProps {
  technique: TechniqueSpec;
  evaluation: TechniqueEvaluation | null;
  sessionAvgScore: number;
  validReps: number;
  holdProgress: number; // 0..1 toward 1.5s ideal hold
  totalHoldSec: number;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  showGuide: boolean;
  onToggleGuide: () => void;
  showAngles: boolean;
  onToggleAngles: () => void;
  showBall: boolean;
  onToggleBall: () => void;
  onResetSession: () => void;
}

const STATUS_META: Record<
  MetricStatus,
  { label: string; colorClass: string; bgSoft: string; Icon: typeof CheckCircle2 }
> = {
  ideal: {
    label: 'Ideal',
    colorClass: 'text-[#059669]',
    bgSoft: 'bg-[#ECFDF5]',
    Icon: CheckCircle2,
  },
  hampir: {
    label: 'Hampir',
    colorClass: 'text-[#D97706]',
    bgSoft: 'bg-[#FFFBEB]',
    Icon: AlertTriangle,
  },
  koreksi: {
    label: 'Koreksi',
    colorClass: 'text-[#DC2626]',
    bgSoft: 'bg-[#FEF2F2]',
    Icon: XCircle,
  },
  tidak_terlihat: {
    label: 'Menunggu',
    colorClass: 'text-slate-500',
    bgSoft: 'bg-slate-100',
    Icon: EyeOff,
  },
};

export function FeedbackDeck({
  technique,
  evaluation,
  sessionAvgScore,
  validReps,
  holdProgress,
  totalHoldSec,
  voiceEnabled,
  onToggleVoice,
  showGuide,
  onToggleGuide,
  showAngles,
  onToggleAngles,
  showBall,
  onToggleBall,
  onResetSession,
}: FeedbackDeckProps) {
  const status: MetricStatus = evaluation?.status ?? 'tidak_terlihat';
  const meta = STATUS_META[status];
  const StatusIcon = meta.Icon;
  const score = evaluation?.overallScore ?? 0;

  return (
    <aside className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden h-full">
      {/* Primary Score & Coaching Prompt (large for 3–5 m PID visibility) */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {technique.title}
              {evaluation && evaluation.status !== 'tidak_terlihat' && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>Sisi {evaluation.activeSide}</span>
                </>
              )}
            </p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="font-display text-4xl xl:text-5xl font-bold tracking-tight tabular-nums text-slate-900">
                {evaluation && status !== 'tidak_terlihat' ? score : '--'}
              </span>
              <span className="text-base font-medium text-slate-400">/ 100</span>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold ${meta.bgSoft} ${meta.colorClass} shrink-0`}
          >
            <StatusIcon className="w-4 h-4 shrink-0" />
            <span>{meta.label}</span>
          </div>
        </div>

        {/* Instant actionable feedback */}
        <p className={`text-base font-semibold leading-snug ${meta.colorClass === 'text-slate-500' ? 'text-slate-700' : meta.colorClass}`}>
          {evaluation?.primaryFeedback ?? 'Arahkan tubuh siswa ke dalam bingkai kamera.'}
        </p>

        {/* Session stats & hold progress bar */}
        <div className="grid grid-cols-3 gap-3 pt-2.5 border-t border-slate-100">
          <div>
            <span className="block text-xs text-slate-500">Repetisi Ideal</span>
            <span className="block font-mono text-xl font-bold tabular-nums text-slate-900">
              {validReps}
            </span>
          </div>
          <div>
            <span className="block text-xs text-slate-500">Rata-rata</span>
            <span className="block font-mono text-xl font-bold tabular-nums text-slate-900">
              {sessionAvgScore > 0 ? sessionAvgScore : '--'}
            </span>
          </div>
          <div>
            <span className="block text-xs text-slate-500">Tahan Ideal</span>
            <span className="block font-mono text-xl font-bold tabular-nums text-slate-900">
              {totalHoldSec.toFixed(1)}
              <span className="text-xs font-sans font-medium text-slate-500 ml-0.5">dtk</span>
            </span>
          </div>
        </div>

        {/* Hold timer bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-slate-500">
            <span>Tahan posisi ideal 1,5 detik</span>
            <span className="font-mono tabular-nums">{Math.round(holdProgress * 100)}%</span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#059669] transition-all duration-150"
              style={{ width: `${Math.min(100, Math.round(holdProgress * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Joint Metrics List (clean hairline rows, zero nested boxes) */}
      <div className="flex-1 overflow-y-auto px-4 py-1 divide-y divide-slate-100">
        {(evaluation?.metrics ?? []).map((m) => {
          const mMeta = STATUS_META[m.status];
          const MIcon = mMeta.Icon;
          return (
            <div key={m.id} className="py-2.5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">{m.label}</span>
                  <span className="text-xs text-slate-400">Target {m.targetText}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{m.feedback}</p>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-xl font-bold tabular-nums text-slate-900">
                  {m.value !== null ? `${m.value}${m.unit}` : '--'}
                </div>
                <div className={`inline-flex items-center gap-1 text-xs font-semibold ${mMeta.colorClass}`}>
                  <MIcon className="w-3.5 h-3.5" />
                  <span>{mMeta.label}</span>
                </div>
              </div>
            </div>
          );
        })}

        {!evaluation && (
          <div className="py-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700">Belum ada tubuh terdeteksi</p>
            <p className="text-xs text-slate-500">
              {technique.cameraAngle}. Pastikan pencahayaan ruangan terang dan kontras dengan pakaian siswa.
            </p>
          </div>
        )}
      </div>

      {/* Touch-friendly Quick Controls */}
      <div className="p-4 border-t border-slate-200 bg-slate-50 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onToggleVoice}
          className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            voiceEnabled
              ? 'bg-[#0284C7] text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          {voiceEnabled ? <Volume2 className="w-4 h-4 shrink-0" /> : <VolumeX className="w-4 h-4 shrink-0" />}
          <span>{voiceEnabled ? 'Suara Aktif' : 'Suara Mati'}</span>
        </button>

        <button
          type="button"
          onClick={onResetSession}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-lg text-sm font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4 shrink-0" />
          <span>Ulang Sesi</span>
        </button>

        <button
          type="button"
          onClick={onToggleBall}
          className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap col-span-2 ${
            showBall
              ? 'bg-[#0284C7]/12 text-[#0284C7] border border-[#0284C7]/30'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
          }`}
        >
          {showBall ? 'Bola Virtual dari Depan: Tampil' : 'Bola Virtual dari Depan: Sembunyi'}
        </button>

        <button
          type="button"
          onClick={onToggleAngles}
          className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            showAngles
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
          }`}
        >
          {showAngles ? 'Busur Sudut: Ya' : 'Busur Sudut: Tidak'}
        </button>

        <button
          type="button"
          onClick={onToggleGuide}
          className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            showGuide
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
          }`}
        >
          {showGuide ? 'Bingkai Bantu: Ya' : 'Bingkai Bantu: Tidak'}
        </button>
      </div>
    </aside>
  );
}
