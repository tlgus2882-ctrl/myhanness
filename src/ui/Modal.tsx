import { useEffect, useRef, type ReactNode } from 'react';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => prev?.focus();
  }, []);
  return (
    <div className="backdrop">
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="dialog"
        onKeyDown={e => {
          if (e.key === 'Escape') onClose();
          if (e.key !== 'Tab') return;
          const f = [...ref.current!.querySelectorAll<HTMLElement>('button:not([disabled]),select,input,[href]')];
          if (!f.length) return;
          const first = f[0], last = f[f.length - 1], a = document.activeElement;
          if (e.shiftKey && (a === first || a === ref.current)) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
        }}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}
