import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { GripHorizontal, RotateCcw } from 'lucide-react';

interface DraggablePanelProps {
  id?: string;
  title: string;
  subtitle?: string;
  initialCorner: 'top-left' | 'top-right';
  className?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  /** Keep panel pointer events isolated from WebGL orbit/drag */
  pointerEvents?: 'auto';
}

export function DraggablePanel({
  title,
  subtitle,
  initialCorner,
  className = '',
  headerRight,
  children,
}: DraggablePanelProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const clampOffset = useCallback((nextX: number, nextY: number) => {
    const el = panelRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) return { x: nextX, y: nextY };

    const pW = parent.clientWidth;
    const pH = parent.clientHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const baseLeft = initialCorner === 'top-left' ? 12 : Math.max(12, pW - w - 12);
    const baseTop = 12;

    const minX = 8 - baseLeft;
    const maxX = Math.max(minX, pW - w - 8 - baseLeft);
    const minY = 8 - baseTop;
    const maxY = Math.max(minY, pH - h - 8 - baseTop);

    return {
      x: Math.min(maxX, Math.max(minX, nextX)),
      y: Math.min(maxY, Math.max(minY, nextY)),
    };
  }, [initialCorner]);

  // Re-clamp on viewport resize so panel is never lost off-screen
  useEffect(() => {
    const onResize = () => {
      setOffset((prev) => clampOffset(prev.x, prev.y));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampOffset]);

  const onHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore drags started on interactive buttons inside header
    if ((e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const onHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    setOffset(clampOffset(st.origX + dx, st.origY + dy));
  };

  const onHandlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStateRef.current = null;
  };

  const cornerClass = initialCorner === 'top-left' ? 'top-3 left-3' : 'top-3 right-3';
  const isMoved = Math.abs(offset.x) > 4 || Math.abs(offset.y) > 4;

  return (
    <div
      ref={panelRef}
      style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
      onPointerDown={(e) => e.stopPropagation()}
      className={`absolute ${cornerClass} z-30 rounded-xl bg-[#0F172A]/95 border border-slate-600/80 text-white shadow-2xl overflow-hidden ${className}`}
    >
      {/* Drag Handle Bar */}
      <div
        onPointerDown={onHandlePointerDown}
        onPointerMove={onHandlePointerMove}
        onPointerUp={onHandlePointerUp}
        onPointerCancel={onHandlePointerUp}
        onDoubleClick={() => setOffset({ x: 0, y: 0 })}
        title="Seret untuk memindahkan papan (klik 2× untuk kembali ke sudut)"
        className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-800/95 border-b border-slate-700/80 cursor-grab active:cursor-grabbing touch-none select-none"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="text-[11px] font-bold tracking-wide text-slate-100 truncate">
            {title}
          </span>
          {subtitle && (
            <span className="hidden sm:inline text-[10px] text-slate-400 truncate">
              · {subtitle}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isMoved && (
            <button
              type="button"
              onClick={() => setOffset({ x: 0, y: 0 })}
              title="Kembalikan posisi papan"
              className="inline-flex items-center justify-center w-6 h-6 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          {headerRight}
        </div>
      </div>
      <div className="px-3.5 py-2.5">{children}</div>
    </div>
  );
}
