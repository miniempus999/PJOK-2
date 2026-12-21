import { Save, Shield } from 'lucide-react';
import type { AppView } from '../types/pjok';
import type { BrandingConfig } from '../lib/brandingStorage';

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  recordCount: number;
  onOpenSave: () => void;
  branding: BrandingConfig;
  onOpenBranding: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  recordCount,
  onOpenSave,
  branding,
  onOpenBranding,
}: TopBarProps) {
  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'latihan', label: 'Latihan' },
    { id: 'lapangan', label: 'Lapangan' },
    { id: 'soal', label: 'Bank Soal' },
    { id: 'rekap', label: recordCount > 0 ? `Rekap (${recordCount})` : 'Rekap' },
    { id: 'panduan', label: 'Panduan' },
  ];

  return (
    <header className="w-full bg-[#131A4D] border-b-2 border-[#FACC15]/85 px-2.5 sm:px-4 md:px-6 h-[54px] flex items-center justify-between gap-2.5 sm:gap-5 md:gap-8 shrink-0 z-30 text-white shadow-sm">
      {/* Zone 1: Eagle Crest + Single-line Brand Wordmark (crest-only on narrow phones) */}
      <button
        type="button"
        onClick={onOpenBranding}
        title="Klik untuk ganti logo & identitas KKG"
        className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] rounded-lg pr-0.5 sm:pr-1"
      >
        <span className="w-9 h-9 rounded-full bg-white p-0.5 flex items-center justify-center shadow-sm shrink-0 overflow-hidden transition-transform group-hover:scale-105">
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt={`Logo ${branding.orgName}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          ) : (
            <Shield className="w-5 h-5 text-[#131A4D]" />
          )}
        </span>
        <span className="hidden sm:inline font-display text-base md:text-lg font-bold tracking-tight text-white truncate max-w-[170px] md:max-w-[230px]">
          {branding.orgName}
        </span>
      </button>

      {/* Zone 2: Clean single-line navigation links */}
      <nav className="flex-1 min-w-0 flex items-center sm:justify-center gap-3.5 sm:gap-5 md:gap-7 overflow-x-auto no-scrollbar" aria-label="Navigasi utama">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`relative py-2 text-[13px] sm:text-sm md:text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] rounded ${
                isActive ? 'text-[#FACC15]' : 'text-slate-200 hover:text-white'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#FACC15] rounded-full"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action */}
      <button
        type="button"
        onClick={onOpenSave}
        aria-label="Simpan Skor"
        className="inline-flex items-center justify-center gap-2 px-2.5 sm:px-4 py-1.5 min-h-[38px] min-w-[38px] text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#FDE047] active:scale-[0.98] rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#131A4D] focus-visible:ring-[#FACC15]"
      >
        <Save className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Simpan Skor</span>
      </button>
    </header>
  );
}
