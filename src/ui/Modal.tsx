import { useEffect, useRef, type ReactNode } from 'react';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="backdrop">
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="dialog"
        onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}
