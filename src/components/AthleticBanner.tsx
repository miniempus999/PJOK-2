import type { ReactNode } from 'react';
import { Shield, Upload } from 'lucide-react';
import { getSportBranchLabel, type BrandingConfig } from '../lib/brandingStorage';

interface AthleticBannerProps {
  branding: BrandingConfig;
  title: string;
  description: string;
  onOpenBranding: () => void;
  actions?: ReactNode;
  bottomSlot?: ReactNode;
}

export function AthleticBanner({
  branding,
  title,
  description,
  onOpenBranding,
  actions,
  bottomSlot,
}: AthleticBannerProps) {
  const sportLabel = getSportBranchLabel(branding.activeSport);

  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F1540] via-[#172166] to-[#1E318A] text-white border-b-4 border-[#FACC15] shadow-md">
      {/* Subtle geometric court-line SVG motif */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 220"
        preserveAspectRatio="xMaxYMid slice"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.11]"
      >
        <circle cx="710" cy="110" r="115" fill="none" stroke="#FACC15" strokeWidth="2.5" />
        <circle cx="710" cy="110" r="68" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
        <line x1="520" y1="-20" x2="430" y2="240" stroke="#FFFFFF" strokeWidth="2" />
        <line x1="555" y1="-20" x2="465" y2="240" stroke="#FACC15" strokeWidth="1.5" />
        <line x1="0" y1="196" x2="800" y2="196" stroke="#FFFFFF" strokeWidth="1" />
      </svg>

      <div className="relative p-5 md:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          {/* Crest + Editorial Title */}
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onOpenBranding}
              title="Klik untuk mengganti logo KKG atau sekolah"
              className="group relative w-16 h-16 md:w-20 md:h-20 rounded-full bg-white p-1 shadow-lg ring-2 ring-[#FACC15]/80 shrink-0 cursor-pointer overflow-hidden transition-transform hover:scale-105"
            >
              {branding.logoUrl ? (
                <img
                  src={branding.logoUrl}
                  alt={`Logo ${branding.orgName}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <Shield className="w-9 h-9 text-[#131A4D] m-auto" />
              )}
              <span className="absolute inset-0 bg-[#131A4D]/75 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                <Upload className="w-5 h-5" />
              </span>
            </button>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#FDE047]">
                <span className="truncate max-w-[260px]">{branding.orgName}</span>
                <span aria-hidden="true" className="text-white/45">·</span>
                <span className="text-sky-200">{sportLabel}</span>
              </div>
              <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white text-balance">
                {title}
              </h1>
              <p className="text-sm text-slate-200/90 max-w-2xl leading-relaxed">
                {description}
              </p>
            </div>
          </div>

          {/* Action Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenBranding}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 text-[#FACC15]" />
              <span>Logo &amp; KKG</span>
            </button>
            {actions}
          </div>
        </div>

        {bottomSlot}
      </div>
    </section>
  );
}
