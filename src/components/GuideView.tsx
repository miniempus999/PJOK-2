import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Shield,
  Tv,
  Upload,
} from 'lucide-react';
import { getTechniquesForSport } from '../lib/volleyballRules';
import {
  SPORT_BRANCHES,
  type BrandingConfig,
} from '../lib/brandingStorage';
import type { TechniqueId } from '../types/pjok';
import { AthleticBanner } from './AthleticBanner';

interface GuideViewProps {
  branding: BrandingConfig;
  onChangeSport: (sport: 'bola_voli' | 'sepak_bola') => void;
  onOpenBranding: () => void;
  onStartTechnique: (id: TechniqueId) => void;
}

const SETUP_STEPS = [
  {
    num: '01',
    title: 'Menghadap Depan (TV / PID)',
    desc: 'Posisi default menghadap depan agar siswa bisa melihat layar dan menyambut bola virtual. Jarak berdiri ideal 1,8–3 meter.',
  },
  {
    num: '02',
    title: 'Arah Datang Bola',
    desc: 'Gunakan Bola Virtual untuk latihan timing tanpa bola asli. Saat memakai bola sungguhan, lempar dari samping depan agar layar TV tetap aman.',
  },
  {
    num: '03',
    title: 'Skala Tubuh & Sudut 3D',
    desc: 'Sensor membaca tekukan siku & lutut secara 3D. Gunakan sudut kamera Samping bila ingin menilai ayunan lengan lebih mendetail.',
  },
  {
    num: '04',
    title: 'Cahaya & Latar Bersih',
    desc: 'Hindari cahaya jendela terang tepat di belakang siswa. Minta antrean siswa menunggu di luar bingkai agar kerangka tetap terkunci.',
  },
];

export function GuideView({
  branding,
  onChangeSport,
  onOpenBranding,
  onStartTechnique,
}: GuideViewProps) {
  const activeSport: 'bola_voli' | 'sepak_bola' =
    branding.activeSport === 'sepak_bola' ? 'sepak_bola' : 'bola_voli';
  const activeSpecs = getTechniquesForSport(activeSport);

  return (
    <main className="max-w-7xl mx-auto w-full px-4 md:px-8 py-6 md:py-8 space-y-8">
      <AthleticBanner
        branding={branding}
        title="Panduan TV Kelas & Standar PJOK"
        description={branding.tagline}
        onOpenBranding={onOpenBranding}
        actions={
          <button
            type="button"
            onClick={onOpenBranding}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] text-[#0F172A] text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Logo KKG</span>
          </button>
        }
      />

      {/* Quick Identity & Multi-Sport Readiness Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* KKG Crest Identity Card */}
        <div className="lg:col-span-4 bg-white border border-slate-200 border-t-4 border-t-[#131A4D] rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-slate-50 border border-slate-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
              {branding.logoUrl ? (
                <img
                  src={branding.logoUrl}
                  alt={`Logo ${branding.orgName}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <Shield className="w-8 h-8 text-[#131A4D]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">Identitas Aktif</p>
              <h2 className="font-display text-lg font-bold text-[#131A4D] truncate">
                {branding.orgName}
              </h2>
              <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{branding.tagline}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenBranding}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] rounded-xl bg-[#131A4D] hover:bg-[#1E2B7A] text-white text-sm font-bold transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#FACC15]" />
            <span>Ganti Logo / Nama Sekolah</span>
          </button>
        </div>

        {/* Multi-Sport Platform Roadmap */}
        <div className="lg:col-span-8 bg-white border border-slate-200 border-t-4 border-t-[#FACC15] rounded-2xl p-5 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#131A4D]">
              Peta Pengembangan Cabang Olahraga PJOK
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              Siap diperluas di luar Bola Voli
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {SPORT_BRANCHES.map((branch) => {
              const isSelected = branch.id === activeSport;
              const isActiveClickable =
                branch.available && (branch.id === 'bola_voli' || branch.id === 'sepak_bola');
              return (
                <button
                  key={branch.id}
                  type="button"
                  disabled={!isActiveClickable}
                  onClick={() => {
                    if (isActiveClickable) {
                      onChangeSport(branch.id as 'bola_voli' | 'sepak_bola');
                    }
                  }}
                  className={`text-left rounded-xl p-3.5 border space-y-1.5 transition-colors ${
                    isSelected
                      ? 'bg-[#131A4D] border-[#FACC15] text-white ring-2 ring-[#FACC15]/40 cursor-pointer'
                      : isActiveClickable
                        ? 'bg-emerald-50/70 border-emerald-300 text-slate-900 hover:bg-emerald-100/70 cursor-pointer'
                        : 'bg-slate-50 border-slate-200 text-slate-800 cursor-default'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold">{branch.label}</span>
                    {branch.available ? (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                          isSelected ? 'text-[#FACC15]' : 'text-emerald-700'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isSelected ? 'Dipilih' : 'Aktif'}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                        <Clock className="w-3 h-3" />
                        <span>Segera</span>
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
                      isSelected ? 'text-slate-200' : 'text-slate-600'
                    }`}
                  >
                    {branch.summary}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4 Setup Tips for Government Smart TV / PID */}
      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Tv className="w-5 h-5 text-[#131A4D]" />
          <h2 className="font-display text-xl md:text-2xl font-bold text-[#131A4D]">
            Pemasangan di TV / Papan Interaktif Digital (PID)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {SETUP_STEPS.map((step) => (
            <div
              key={step.num}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 shadow-sm"
            >
              <span className="inline-block font-mono text-2xl font-bold text-[#131A4D] tabular-nums">
                {step.num}
              </span>
              <h3 className="font-display text-base font-bold text-slate-900">
                {step.title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sepak Bola Camera Tip */}
      {activeSport === 'sepak_bola' && (
        <section className="rounded-2xl bg-[#131A4D] text-white p-5 md:p-6 border border-[#FACC15]/40 shadow-sm space-y-2">
          <h3 className="font-display text-lg font-bold text-[#FACC15]">
            Tips Kamera untuk Latihan Sepak Bola
          </h3>
          <p className="text-sm text-slate-200 leading-relaxed">
            Untuk teknik kaki (<strong>Passing Dalam, Kontrol Bola, dan Shooting</strong>), minta
            siswa berdiri <strong>2,2–3,5 meter</strong> di depan kamera agar tubuh dari kepala
            sampai mata kaki terlihat utuh. Bila ruang kelas sempit atau memakai webcam laptop,
            pilih materi <strong>Menyundul (Heading)</strong> karena cukup pinggang ke atas saja
            yang masuk bingkai!
          </p>
        </section>
      )}

      {/* Technique Breakdown Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl md:text-2xl font-bold text-[#131A4D]">
            Rubrik Teknik Dasar {activeSport === 'sepak_bola' ? 'Sepak Bola' : 'Bola Voli'}
          </h2>
          <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl">
            <button
              type="button"
              onClick={() => onChangeSport('bola_voli')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                activeSport === 'bola_voli'
                  ? 'bg-[#131A4D] text-white'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              Bola Voli
            </button>
            <button
              type="button"
              onClick={() => onChangeSport('sepak_bola')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                activeSport === 'sepak_bola'
                  ? 'bg-[#131A4D] text-white'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              Sepak Bola
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {activeSpecs.map((spec, idx) => (
            <article
              key={spec.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm"
            >
              <div className="px-6 py-4 bg-[#131A4D] text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#FACC15]">
                    {String(idx + 1).padStart(2, '0')} · {spec.cameraAngle}
                  </span>
                  <h3 className="font-display text-xl font-bold text-white truncate">
                    {spec.title}
                  </h3>
                </div>
              </div>

              <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-4">
                  <p className="text-sm text-slate-700 leading-relaxed">{spec.summary}</p>

                  <div className="space-y-2 border-t border-slate-100 pt-3.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Langkah Benar</span>
                    </span>
                    <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                      {spec.idealSteps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2 border-t border-slate-100 pt-3.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Kesalahan Umum</span>
                    </span>
                    <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                      {spec.commonMistakes.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartTechnique(spec.id)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#131A4D] hover:bg-[#1E2B7A] text-white text-sm font-bold transition-colors cursor-pointer mt-2"
                >
                  <span>Latihan {spec.shortTitle}</span>
                  <ArrowRight className="w-4 h-4 text-[#FACC15]" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
