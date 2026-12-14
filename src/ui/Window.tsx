import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useEscape } from './escape';

export function Window({ title, onClose, y = 60, left, focusKey, focusDialog, children }: { title: string; onClose: () => void; y?: number; left?: boolean; focusKey?: unknown; focusDialog?: boolean; children: ReactNode }) {
  useEscape(onClose, 2);
  const ref = useRef<HTMLDivElement>(null);
  // 열 때의 포커스 위치는 한 번만 기억하고, 닫힐 때 돌려놓는다 (열린 사이 사라진 요소는 건너뛴다)
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => { if (before?.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  // focusKey가 바뀌면 내용이 바뀐 것이니 포커스를 다시 잡는다. focusDialog면 버튼이 아니라 창 자체에 둔다
  useLayoutEffect(() => {
    const w = ref.current!;
    const first = focusDialog ? w : w.querySelector<HTMLElement>('input:not([type=hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled)')
      ?? [...w.querySelectorAll<HTMLElement>('button:not(:disabled)')].find(b => b.getAttribute('aria-label') !== '닫기') ?? w;
    first.focus({ preventScroll: true });
  }, [focusKey, focusDialog]);
  const top = Math.min(Math.max(50, y), window.innerHeight - 320);
  return (
    <div ref={ref} tabIndex={-1} className="window" role="dialog" aria-label={title} style={{ top, maxHeight: `calc(100vh - ${top + 8}px)`, overflow: 'auto', ...(left && { left: 12, right: 'auto' }) }}>
      <div className="window-head"><b>{title}</b><button aria-label="닫기" onClick={onClose}>✕</button></div>
      {children}
    </div>
  );
}
