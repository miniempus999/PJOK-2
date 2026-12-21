export const DEFAULT_KKG_LOGO_URL =
  '/assets/aistudio/WhatsApp_Image_2026-01-13_at_21.44.46-removebg-preview_81a6ddc4.png';

export const BRANDING_STORAGE_KEY = 'pjok_arena_branding_v1';

export type SportBranchId =
  | 'bola_voli'
  | 'sepak_bola'
  | 'bola_basket'
  | 'bulu_tangkis'
  | 'atletik'
  | 'senam_lantai';

export interface SportBranchMeta {
  id: SportBranchId;
  label: string;
  available: boolean;
  summary: string;
}

export const SPORT_BRANCHES: SportBranchMeta[] = [
  {
    id: 'bola_voli',
    label: 'Bola Voli',
    available: true,
    summary: 'Analisis gerak kamera, simulasi lapangan 3D 360°, bank soal & rekap nilai aktif.',
  },
  {
    id: 'sepak_bola',
    label: 'Sepak Bola',
    available: true,
    summary: 'Analisis kaki & sundulan via kamera, lapangan 3D 360°, bank soal & rekap nilai aktif.',
  },
  {
    id: 'bola_basket',
    label: 'Bola Basket',
    available: false,
    summary: 'Rencana modul: chest pass, dribble, lay-up & simulasi half-court 3D.',
  },
  {
    id: 'bulu_tangkis',
    label: 'Bulu Tangkis',
    available: false,
    summary: 'Rencana modul: servis pendek/panjang, lob, smash & posisi footwork.',
  },
  {
    id: 'atletik',
    label: 'Atletik',
    available: false,
    summary: 'Rencana modul: start jongkok, lari jarak pendek, lompat jauh & tolak peluru.',
  },
  {
    id: 'senam_lantai',
    label: 'Senam Lantai',
    available: false,
    summary: 'Rencana modul: guling depan, guling belakang, sikap lilin & keseimbangan.',
  },
];

export interface BrandingConfig {
  orgName: string;
  tagline: string;
  logoUrl: string;
  activeSport: SportBranchId;
}

export const DEFAULT_BRANDING: BrandingConfig = {
  orgName: 'KKG PJOK Kec. Sukomoro',
  tagline: 'Platform Pembelajaran & Penilaian PJOK Digital',
  logoUrl: DEFAULT_KKG_LOGO_URL,
  activeSport: 'bola_voli',
};

export function loadBranding(): BrandingConfig {
  try {
    const raw = window.localStorage.getItem(BRANDING_STORAGE_KEY);
    if (!raw) return DEFAULT_BRANDING;
    const parsed = JSON.parse(raw) as Partial<BrandingConfig>;
    return {
      orgName: typeof parsed.orgName === 'string' && parsed.orgName.trim()
        ? parsed.orgName.trim()
        : DEFAULT_BRANDING.orgName,
      tagline: typeof parsed.tagline === 'string' && parsed.tagline.trim()
        ? parsed.tagline.trim()
        : DEFAULT_BRANDING.tagline,
      logoUrl: typeof parsed.logoUrl === 'string' && parsed.logoUrl.trim()
        ? parsed.logoUrl
        : DEFAULT_KKG_LOGO_URL,
      activeSport: SPORT_BRANCHES.some((s) => s.id === parsed.activeSport)
        ? (parsed.activeSport as SportBranchId)
        : DEFAULT_BRANDING.activeSport,
    };
  } catch {
    return DEFAULT_BRANDING;
  }
}

export function saveBranding(config: BrandingConfig): void {
  try {
    window.localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function getSportBranchLabel(id: SportBranchId): string {
  return SPORT_BRANCHES.find((s) => s.id === id)?.label ?? 'Bola Voli';
}
