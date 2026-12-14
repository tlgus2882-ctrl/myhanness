import { test, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWalk, roomAt } from '../../src/ui/useWalk';

afterEach(() => vi.unstubAllGlobals());
const rects = { a: { x: 0, y: 0, w: 10, h: 10, door: 5 }, b: { x: 0, y: 20, w: 10, h: 10, door: 5 } };
type P = [number, number];
let q: FrameRequestCallback[] = [];
const flush = (t: number) => act(() => { const c = q; q = []; c.forEach(f => f(t)); });
const setup = () => {
  q = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => q.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  return renderHook((a: { room: string; p: P; s: number }) => useWalk(a.room, a.p, rects, 15, a.s), { initialProps: { room: 'a', p: [2, 2] as P, s: 1 } });
};

test('일시정지 중 방을 옮기라는 상태가 와도 멈춰 있고, 다시 누르면 새 목적지로 걷는다', () => {
  const h = setup();
  flush(0); flush(1e6); // 자리에 닿아 쉼
  h.rerender({ room: 'a', p: [8, 8], s: 1 }); // 걷기 시작
  flush(2e6); // 첫 프레임(dt 0)이 다음 프레임을 예약
  h.rerender({ room: 'a', p: [8, 8], s: 0 }); // 일시정지
  flush(2e6 + 100);
  expect(q).toHaveLength(0); // 루프가 멈췄다
  const paused = h.result.current.pos;
  expect(() => h.rerender({ room: 'b', p: [3, 22], s: 0 })).not.toThrow();
  flush(3e6); flush(3e6 + 100);
  expect(h.result.current.pos).toEqual(paused);
  expect(q).toHaveLength(0);
  h.rerender({ room: 'b', p: [3, 22], s: 1 }); // 다시 걷기
  let t = 4e6; flush(t);
  for (let i = 0; i < 60 && q.length; i++) flush(t += 250);
  expect(h.result.current.pos).not.toEqual(paused);
  expect(roomAt(rects, h.result.current.pos)).toBe('b');
  expect(h.result.current.done).toBe(true);
});
