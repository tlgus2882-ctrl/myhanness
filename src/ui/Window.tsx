import { useEffect, type ReactNode } from 'react';

export function Window({ title, onClose, y = 60, children }: { title: string; onClose: () => void; y?: number; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  const top = Math.min(Math.max(50, y), window.innerHeight - 320);
  return (
    <div className="window" role="dialog" aria-label={title} style={{ top, maxHeight: `calc(100vh - ${top + 8}px)`, overflow: 'auto' }}>
      <div className="window-head"><b>{title}</b><button aria-label="닫기" onClick={onClose}>✕</button></div>
      {children}
    </div>
  );
}
