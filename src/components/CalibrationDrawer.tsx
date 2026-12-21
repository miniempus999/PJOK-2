import { RotateCcw, X } from 'lucide-react';
import type { CalibrationConfig } from '../types/pjok';
import { DEFAULT_CALIBRATION } from '../types/pjok';
import type { ModelQuality } from '../lib/poseLandmarker';

interface CalibrationDrawerProps {
  open: boolean;
  onClose: () => void;
  config: CalibrationConfig;
  onChange: (next: CalibrationConfig) => void;
  devices: MediaDeviceInfo[];
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  modelQuality: ModelQuality;
  onChangeModelQuality: (q: ModelQuality) => void;
}

export function CalibrationDrawer({
  open,
  onClose,
  config,
  onChange,
  devices,
  selectedDeviceId,
  onSelectDevice,
  modelQuality,
  onChangeModelQuality,
}: CalibrationDrawerProps) {
  if (!open) return null;

  const update = <K extends keyof CalibrationConfig>(key: K, val: CalibrationConfig[K]) => {
    onChange({ ...config, [key]: val });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-end p-0 md:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kalibrasi-title"
    >
      <div
        className="w-full max-w-md h-full md:h-auto md:max-h-[92vh] bg-white md:rounded-xl border border-slate-200 shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="kalibrasi-title" className="font-display text-xl font-bold text-slate-900">
              Kalibrasi Kamera PID
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Sesuaikan posisi kerangka bila lensa webcam miring atau lebar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel kalibrasi"
            className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Camera selection */}
          {devices.length > 0 && (
            <div className="space-y-2">
              <label htmlFor="pid-camera-select" className="block text-sm font-semibold text-slate-900">
                Perangkat Kamera
              </label>
              <select
                id="pid-camera-select"
                value={selectedDeviceId}
                onChange={(e) => onSelectDevice(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              >
                {devices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Kamera ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Fit mode */}
          <div className="space-y-2">
            <span className="block text-sm font-semibold text-slate-900">
              Skala Tampilan Video
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => update('fitMode', 'contain')}
                className={`min-h-[44px] px-3 rounded-md text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  config.fitMode === 'contain'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Penuh (Tanpa Potong)
              </button>
              <button
                type="button"
                onClick={() => update('fitMode', 'cover')}
                className={`min-h-[44px] px-3 rounded-md text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  config.fitMode === 'cover'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Isi Layar (Cover)
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Gunakan <strong>Penuh</strong> agar kepala dan kaki siswa tidak terpotong di TV.
            </p>
          </div>

          {/* Mirror toggle */}
          <div className="flex items-center justify-between gap-4 py-1 border-t border-slate-100 pt-4">
            <div>
              <span className="block text-sm font-semibold text-slate-900">Balik Kiri–Kanan (Cermin)</span>
              <span className="block text-xs text-slate-500">
                Aktifkan agar gerakan siswa sesuai cermin di layar TV.
              </span>
            </div>
            <button
              type="button"
              onClick={() => update('mirror', !config.mirror)}
              className={`min-h-[44px] px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                config.mirror
                  ? 'bg-[#0284C7] text-white'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              }`}
            >
              {config.mirror ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>

          {/* Fine offsets */}
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <label htmlFor="offset-x" className="font-semibold text-slate-900">
                  Geser Horizontal Kerangka
                </label>
                <span className="font-mono tabular-nums text-slate-600">
                  {Math.round(config.offsetX * 100)}%
                </span>
              </div>
              <input
                id="offset-x"
                type="range"
                min={-0.18}
                max={0.18}
                step={0.01}
                value={config.offsetX}
                onChange={(e) => update('offsetX', parseFloat(e.target.value))}
                className="w-full pid-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <label htmlFor="offset-y" className="font-semibold text-slate-900">
                  Geser Vertikal Kerangka
                </label>
                <span className="font-mono tabular-nums text-slate-600">
                  {Math.round(config.offsetY * 100)}%
                </span>
              </div>
              <input
                id="offset-y"
                type="range"
                min={-0.18}
                max={0.18}
                step={0.01}
                value={config.offsetY}
                onChange={(e) => update('offsetY', parseFloat(e.target.value))}
                className="w-full pid-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <label htmlFor="scale-skeleton" className="font-semibold text-slate-900">
                  Skala Kerangka
                </label>
                <span className="font-mono tabular-nums text-slate-600">
                  {Math.round(config.scale * 100)}%
                </span>
              </div>
              <input
                id="scale-skeleton"
                type="range"
                min={0.85}
                max={1.15}
                step={0.01}
                value={config.scale}
                onChange={(e) => update('scale', parseFloat(e.target.value))}
                className="w-full pid-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <label htmlFor="smoothing-slider" className="font-semibold text-slate-900">
                  Respons vs Stabilitas
                </label>
                <span className="font-mono tabular-nums text-slate-600">
                  {Math.round(config.smoothing * 100)}%
                </span>
              </div>
              <input
                id="smoothing-slider"
                type="range"
                min={0.15}
                max={0.85}
                step={0.05}
                value={config.smoothing}
                onChange={(e) => update('smoothing', parseFloat(e.target.value))}
                className="w-full pid-slider"
              />
              <p className="text-xs text-slate-500">
                Geser ke kiri agar garis lebih tenang; ke kanan agar lebih cepat mengikuti ayunan.
              </p>
            </div>
          </div>

          {/* Model quality */}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <span className="block text-sm font-semibold text-slate-900">
              Kecepatan Deteksi Pose
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeModelQuality('lite')}
                className={`min-h-[44px] px-3 rounded-md text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  modelQuality === 'lite'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cepat (TV / PID)
              </button>
              <button
                type="button"
                onClick={() => onChangeModelQuality('full')}
                className={`min-h-[44px] px-3 rounded-md text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  modelQuality === 'full'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Presisi Tinggi
              </button>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_CALIBRATION })}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Kalibrasi</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 rounded-lg text-sm font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors cursor-pointer whitespace-nowrap"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
