import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, RotateCcw, Shield, Upload, X } from 'lucide-react';
import {
  DEFAULT_BRANDING,
  DEFAULT_KKG_LOGO_URL,
  SPORT_BRANCHES,
  type BrandingConfig,
  type SportBranchId,
} from '../lib/brandingStorage';
import { compressImageFileToDataUrl } from '../lib/quizMedia';

interface BrandingModalProps {
  open: boolean;
  branding: BrandingConfig;
  onSave: (next: BrandingConfig) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function BrandingModal({
  open,
  branding,
  onSave,
  onClose,
  onNotify,
}: BrandingModalProps) {
  const [orgName, setOrgName] = useState(branding.orgName);
  const [tagline, setTagline] = useState(branding.tagline);
  const [logoUrl, setLogoUrl] = useState(branding.logoUrl);
  const [activeSport, setActiveSport] = useState<SportBranchId>(branding.activeSport);
  const [uploading, setUploading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setOrgName(branding.orgName);
      setTagline(branding.tagline);
      setLogoUrl(branding.logoUrl);
      setActiveSport(branding.activeSport);
      setImgFailed(false);
    }
  }, [open, branding]);

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (!file.type.startsWith('image/')) {
      onNotify('Pilih file gambar logo (PNG, JPG, atau WebP)');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 480);
      setLogoUrl(dataUrl);
      setImgFailed(false);
      onNotify('Logo berhasil dimuat, klik Simpan Identitas untuk menerapkan');
    } catch {
      onNotify('Gagal membaca file gambar. Coba file lain.');
    } finally {
      setUploading(false);
    }
  };

  const handleReset = () => {
    setOrgName(DEFAULT_BRANDING.orgName);
    setTagline(DEFAULT_BRANDING.tagline);
    setLogoUrl(DEFAULT_KKG_LOGO_URL);
    setActiveSport(DEFAULT_BRANDING.activeSport);
    setImgFailed(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      orgName: orgName.trim() || DEFAULT_BRANDING.orgName,
      tagline: tagline.trim() || DEFAULT_BRANDING.tagline,
      logoUrl: logoUrl.trim() || DEFAULT_KKG_LOGO_URL,
      activeSport,
    });
    onClose();
    onNotify('Identitas & logo KKG berhasil diperbarui');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B102E]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Logo dan Identitas KKG"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
      >
        {/* Athletic Navy Header */}
        <div className="bg-[#131A4D] border-b-2 border-[#FACC15] px-5 py-4 flex items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-[#FACC15] shrink-0" />
            <h2 className="font-display text-lg font-bold truncate">
              Logo &amp; Identitas KKG / Sekolah
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Live Logo Preview + Upload */}
          <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="w-24 h-24 rounded-full bg-white border-2 border-[#131A4D]/15 shadow-sm flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
              {!imgFailed && logoUrl ? (
                <img
                  src={logoUrl}
                  alt={`Logo ${orgName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Shield className="w-10 h-10 text-[#131A4D]" />
              )}
            </div>

            <div className="flex-1 text-center sm:text-left space-y-2 min-w-0">
              <p className="text-sm font-bold text-slate-900">
                Upload Logo KKG, MGMP, atau Sekolah
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Format PNG transparan disarankan. Tersimpan otomatis di perangkat ini dan tampil di
                Header, Bank Soal, Rekap, dan Panduan.
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-[#131A4D] hover:bg-[#1E2B7A] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Memuat...' : 'Upload Logo Baru'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Logo Bawaan</span>
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="kkg-org-name" className="block text-xs font-bold text-slate-700">
                Nama KKG / Sekolah
              </label>
              <input
                id="kkg-org-name"
                type="text"
                maxLength={36}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Contoh: KKG PJOK Kec. Sukomoro"
                className="w-full min-h-[42px] px-3.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#131A4D]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="kkg-tagline" className="block text-xs font-bold text-slate-700">
                Subjudul / Keterangan Platform
              </label>
              <input
                id="kkg-tagline"
                type="text"
                maxLength={64}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Contoh: Platform Pembelajaran & Penilaian PJOK Digital"
                className="w-full min-h-[42px] px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#131A4D]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="kkg-sport" className="block text-xs font-bold text-slate-700">
                Label Cabang Olahraga Utama (Siap Multi-Cabang)
              </label>
              <select
                id="kkg-sport"
                value={activeSport}
                onChange={(e) => setActiveSport(e.target.value as SportBranchId)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#131A4D]"
              >
                {SPORT_BRANCHES.map((sport) => (
                  <option key={sport.id} value={sport.id}>
                    {sport.label} {sport.available ? '(Modul Aktif)' : '(Segera Hadir)'}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-5 rounded-lg bg-[#131A4D] hover:bg-[#1E2B7A] text-white text-sm font-bold cursor-pointer transition-colors"
          >
            <Check className="w-4 h-4 text-[#FACC15]" />
            <span>Simpan Identitas</span>
          </button>
        </div>
      </form>
    </div>
  );
}
