import { useEffect, useRef, useState } from 'react';
import { route, type Rect } from '../domain/rooms';

type P = [number, number];
const SPEED = 4; // 칸/초

/** 방이 바뀌면 route()를 따라 걷는다. 처음 그릴 때는 걷지 않고 제자리. done = 목적지에 닿음 */
export function useWalk(room: string | null, p: P, rects: Record<string, Rect>, mid: number, speed: number): { pos: P; done: boolean } {
  const [pos, setPos] = useState<P>(p);
  const key = `${room}|${p[0]}|${p[1]}`;
  const [doneKey, setDoneKey] = useState(key);
  const ctx = useRef({ rects, mid, speed }); ctx.current = { rects, mid, speed };
  const cur = useRef<P>(p), prev = useRef(room);
  useEffect(() => {
    const { rects: rs, mid: m } = ctx.current;
    const to = room ? rs[room] : undefined, from = prev.current && prev.current !== room ? rs[prev.current] : undefined;
    prev.current = room;
    const finish = () => { cur.current = p; setPos(p); setDoneKey(key); };
    const instant = typeof requestAnimationFrame !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!to || instant) return finish();
    const pts = from ? route(from, to, m, p) : [p];
    let i = 0, last: number | null = null, id = 0;
    const step = (t: number) => {
      const dt = last === null ? 0 : (t - last) / 1000; last = t;
      let left = dt * SPEED * ctx.current.speed;
      while (i < pts.length && left > 0) {
        const [tx, ty] = pts[i], [x, y] = cur.current, d = Math.hypot(tx - x, ty - y);
        if (d <= left) { cur.current = [tx, ty]; left -= d; i++; } else { cur.current = [x + ((tx - x) * left) / d, y + ((ty - y) * left) / d]; left = 0; }
      }
      setPos(cur.current);
      if (i >= pts.length) setDoneKey(key); else id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- 나머지는 ctx ref로 읽는다
  return { pos, done: doneKey === key };
}
