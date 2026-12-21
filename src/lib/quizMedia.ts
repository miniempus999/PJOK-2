import type { ResolvedMediaKind } from '../types/pjok';

export interface ResolvedQuizMedia {
  kind: ResolvedMediaKind;
  src: string;
  label: string;
}

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{6,15}$/;
const GDRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,80}$/;

function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] ?? '';
    return YOUTUBE_ID_RE.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = url.searchParams.get('v');
    if (vParam && YOUTUBE_ID_RE.test(vParam)) return vParam;
    const parts = url.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
      return YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
    }
  }
  return null;
}

function extractGoogleDriveId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (host !== 'drive.google.com' && host !== 'docs.google.com') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const dIdx = parts.indexOf('d');
  if (dIdx >= 0 && parts[dIdx + 1] && GDRIVE_ID_RE.test(parts[dIdx + 1])) {
    return parts[dIdx + 1];
  }
  const idParam = url.searchParams.get('id');
  if (idParam && GDRIVE_ID_RE.test(idParam)) return idParam;
  return null;
}

/**
 * Safely resolves teacher-provided media URLs (JPG/PNG/WebP, YouTube, Google Drive, MP4/WebM,
 * data:image/..., or session blob: URLs) for rendering in quizzes without unsafe URL schemes.
 */
export function resolveQuizMedia(
  rawUrl?: string,
  hint?: 'image' | 'video',
): ResolvedQuizMedia {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return { kind: 'none', src: '', label: '' };

  if (trimmed.startsWith('data:image/')) {
    return { kind: 'image', src: trimmed, label: 'Gambar tersimpan' };
  }
  if (trimmed.startsWith('blob:')) {
    return {
      kind: hint === 'video' ? 'video' : 'image',
      src: trimmed,
      label: hint === 'video' ? 'Video lokal (sesi ini)' : 'Gambar lokal',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'invalid', src: '', label: 'Tautan tidak valid' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { kind: 'invalid', src: '', label: 'Gunakan tautan https:// atau upload file' };
  }

  const ytId = extractYouTubeId(parsed);
  if (ytId) {
    return {
      kind: 'youtube',
      src: `https://www.youtube.com/embed/${ytId}?rel=0`,
      label: 'Video YouTube',
    };
  }

  const gdId = extractGoogleDriveId(parsed);
  if (gdId) {
    return {
      kind: 'gdrive',
      src: `https://drive.google.com/file/d/${gdId}/preview`,
      label: 'Google Drive',
    };
  }

  const lowerPath = parsed.pathname.toLowerCase();
  if (hint === 'video' || /\.(mp4|webm|ogg|mov|m4v)$/.test(lowerPath)) {
    return { kind: 'video', src: parsed.toString(), label: 'Video langsung' };
  }
  if (hint === 'image' || /\.(jpg|jpeg|png|webp|gif)$/.test(lowerPath)) {
    return { kind: 'image', src: parsed.toString(), label: 'Gambar' };
  }

  // Default fallback for direct image links without extension (e.g., CDNs)
  return { kind: 'image', src: parsed.toString(), label: 'Gambar' };
}

/**
 * Compresses an uploaded image file to a compact JPEG data URL so it saves reliably in localStorage.
 */
export function compressImageFileToDataUrl(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
