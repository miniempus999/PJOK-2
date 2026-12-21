import { useState } from 'react';
import { ExternalLink, ImageOff } from 'lucide-react';
import { resolveQuizMedia } from '../lib/quizMedia';

interface QuizMediaViewerProps {
  mediaUrl?: string;
  mediaHint?: 'image' | 'video';
  compact?: boolean;
}

export function QuizMediaViewer({ mediaUrl, mediaHint, compact = false }: QuizMediaViewerProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgError = Boolean(mediaUrl && failedUrl === mediaUrl);
  const resolved = resolveQuizMedia(mediaUrl, mediaHint);

  if (resolved.kind === 'none') return null;

  if (resolved.kind === 'invalid') {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
        {resolved.label}. Gunakan link gambar (JPG/PNG), YouTube, Google Drive, atau file lokal.
      </div>
    );
  }

  const maxH = compact ? 'max-h-[200px]' : 'max-h-[290px]';

  if (resolved.kind === 'youtube' || resolved.kind === 'gdrive') {
    return (
      <div className="space-y-1.5">
        <div
          className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950 ${
            compact ? 'aspect-video max-h-[210px]' : 'aspect-video max-h-[300px]'
          }`}
        >
          <iframe
            src={resolved.src}
            title={resolved.label}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>Sumber: {resolved.label}</span>
          {mediaUrl && !mediaUrl.startsWith('blob:') && !mediaUrl.startsWith('data:') && (
            <a
              href={mediaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#0284C7] hover:underline"
            >
              <span>Buka tautan</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
    );
  }

  if (resolved.kind === 'video') {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
        <video
          src={resolved.src}
          controls
          playsInline
          className={`w-full ${maxH} object-contain mx-auto block`}
        />
      </div>
    );
  }

  // Image
  if (imgError) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <ImageOff className="w-4 h-4 text-slate-400 shrink-0" />
        <span>Gambar tidak dapat dimuat. Pastikan link publik/langsung (JPG/PNG) aktif.</span>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <img
        src={resolved.src}
        alt="Media soal bola voli"
        onError={() => setFailedUrl(mediaUrl ?? null)}
        className={`w-full ${maxH} object-contain mx-auto block`}
      />
    </div>
  );
}
