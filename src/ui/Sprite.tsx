import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clampIn, type Rect } from '../domain/rooms';
import { ACTIVITY_ICON, ROLE_KO, type Activity, type Employee } from '../domain/team';
import { useWalk } from './useWalk';

export const ISSUE_EVENTS: Activity[] = ['ask', 'done', 'fail'];
export const CELL = 32;
type P = [number, number];
const at = ([x, y]: P) => ({ left: x * CELL, top: y * CELL });

/** 방 안에서만 끌린다. 3px 미만이면 누르기 */
export function Item({ p, rect, zoom, className, label, onClick, onDrop, children }: {
  p: P; rect: Rect; zoom: number; className: string; label: string; onClick?: (e: React.MouseEvent) => void; onDrop: (p: P) => void; children: ReactNode;
}) {
  const [drag, setDrag] = useState<P | null>(null);
  const moved = useRef(false);
  const down = (e: React.PointerEvent) => {
    const [sx, sy] = [e.clientX, e.clientY]; moved.current = false;
    const to = (ev: PointerEvent): P => { const s = CELL * zoom; return clampIn(rect, [p[0] + (ev.clientX - sx) / s, p[1] + (ev.clientY - sy) / s]); };
    const move = (ev: PointerEvent) => { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) >= 3) { moved.current = true; setDrag(to(ev)); } };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      if (moved.current) onDrop(to(ev));
      setDrag(null);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  return (
    <button className={className} aria-label={label} style={at(drag ?? p)} onPointerDown={down} onClick={(e) => { if (!moved.current) onClick?.(e); }}>
      {children}
    </button>
  );
}

export function Sprite({ e, p, rects, mid, speed, level, onClick, onGone }: { e: Employee; p: P; rects: Record<string, Rect>; mid: number; speed: number; level: 1 | 2 | 3; onClick?: () => void; onGone?: () => void }) {
  const { pos, done } = useWalk(e.at, p, rects, mid, speed);
  const out = !!e.leaving && done;
  useEffect(() => { if (out) onGone?.(); }, [out]); // eslint-disable-line react-hooks/exhaustive-deps
  if (out) return null; // 문 밖으로 나간 뒤 사라진다
  return (
    <button data-testid="employee" className={`sprite ${e.role}`} aria-label={`${e.name}, ${ROLE_KO[e.role]}, ${e.status}`} style={at(pos)} onClick={onClick} disabled={!onClick}>
      {e.activity && (level > 1 || ISSUE_EVENTS.includes(e.activity)) && <span className="icon">{ACTIVITY_ICON[e.activity]}</span>}
      <span className="bubble">{e.status}</span>
      <span className="body" />
      <span className="prop" />
    </button>
  );
}
