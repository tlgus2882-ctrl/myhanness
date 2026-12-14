import { useEffect, useRef, type ReactNode } from 'react';
import { useEscape } from './escape';

export function Window({ title, onClose, y = 60, left, children }: { title: string; onClose: () => void; y?: number; left?: boolean; children: ReactNode }) {
  useEscape(onClose, 2);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const w = ref.current!;
    const first = w.querySelector<HTMLElement>('input:not([type=hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled)')
      ?? [...w.querySelectorAll<HTMLElement>('button:not(:disabled)')].find(b => b.getAttribute('aria-label') !== '닫기') ?? w;
    first.focus();
    return () => { if (before?.isConnected) before.focus(); }; // 열린 사이 사라진 요소는 건너뛴다
  }, []);
  const top = Math.min(Math.max(50, y), window.innerHeight - 320);
  return (
    <div ref={ref} tabIndex={-1} className="window" role="dialog" aria-label={title} style={{ top, maxHeight: `calc(100vh - ${top + 8}px)`, overflow: 'auto', ...(left && { left: 12, right: 'auto' }) }}>
      <div className="window-head"><b>{title}</b><button aria-label="닫기" onClick={onClose}>✕</button></div>
      {children}
    </div>
  );
}
