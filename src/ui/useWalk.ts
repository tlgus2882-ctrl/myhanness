import { useEffect, useRef, useState } from 'react';
import { route, type Rect } from '../domain/rooms';

type P = [number, number];
const SPEED = 4; // 칸/초

/** 방이 바뀌면 문 → 복도 → 문을 지나는 길, 같은 방이면 곧장 */
export function walkPath(from: string | null, to: string | null, rects: Record<string, Rect>, mid: number, p: P): P[] {
  const a = from && from !== to ? rects[from] : undefined, b = to ? rects[to] : undefined;
  return a && b ? route(a, b, mid, p) : [p];
}
/** 걷는 도중 자리만 바뀌면 남은 길은 두고 마지막 점만 바꾼다 */
export const retarget = (pts: P[], p: P): P[] => [...pts.slice(0, -1), p];

/** 처음 그릴 때는 걷지 않고 제자리. done = 목적지에 닿음 */
export function useWalk(room: string | null, p: P, rects: Record<string, Rect>, mid: number, speed: number): { pos: P; done: boolean } {
  const [pos, setPos] = useState<P>(p);
  const key = `${room}|${p[0]}|${p[1]}`;
  const [doneKey, setDoneKey] = useState(key);
  const live = useRef({ rects, mid, speed, p, key }); live.current = { rects, mid, speed, p, key };
  const cur = useRef<P>(p), prev = useRef(room);
  const w = useRef<{ pts: P[]; i: number; raf: number; last: number | null }>({ pts: [p], i: 1, raf: 0, last: null });

  const kick = () => {
    const s = w.current;
    if (s.raf) return;
    const instant = typeof requestAnimationFrame !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (instant) { s.i = s.pts.length; cur.current = s.pts.at(-1)!; setPos(cur.current); setDoneKey(live.current.key); return; }
    const step = (t: number) => {
      const dt = s.last === null ? 0 : (t - s.last) / 1000; s.last = t;
      let left = dt * SPEED * live.current.speed;
      while (s.i < s.pts.length && left > 0) {
        const [tx, ty] = s.pts[s.i], [x, y] = cur.current, d = Math.hypot(tx - x, ty - y);
        if (d <= left) { cur.current = [tx, ty]; left -= d; s.i++; } else { cur.current = [x + ((tx - x) * left) / d, y + ((ty - y) * left) / d]; left = 0; }
      }
      setPos(cur.current);
      if (s.i >= s.pts.length) { s.raf = 0; s.last = null; setDoneKey(live.current.key); } else s.raf = requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  };

  useEffect(() => { // 방이 바뀜: 새 길
    const { rects: rs, mid: m, p: dest } = live.current;
    w.current.pts = walkPath(prev.current, room, rs, m, dest); w.current.i = 0; prev.current = room;
    kick();
  }, [room]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // 자리만 바뀜: 걷는 중이면 마지막 점만 교체
    const s = w.current;
    if (s.i < s.pts.length) s.pts = retarget(s.pts, p); else { s.pts = [p]; s.i = 0; }
    kick();
  }, [p[0], p[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cancelAnimationFrame(w.current.raf), []);
  return { pos, done: doneKey === key };
}
