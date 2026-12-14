import { test, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWalk, roomAt } from '../../src/ui/useWalk';

afterEach(() => vi.unstubAllGlobals());
const big = { a: { x: 0, y: 0, w: 10, h: 10, door: 5 }, b: { x: 0, y: 20, w: 10, h: 10, door: 5 } };
const small = { ...big, a: { x: 0, y: 0, w: 4, h: 4, door: 2 } };
type P = [number, number];
let q: FrameRequestCallback[] = []; // 손으로 돌리는 프레임
const flush = (t: number) => act(() => { const c = q; q = []; c.forEach(f => f(t)); });
const setup = () => {
  q = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => q.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  return renderHook((a: { room: string; p: P; rects: typeof big }) => useWalk(a.room, a.p, a.rects, 15, 1), { initialProps: { room: 'a', p: [8, 8] as P, rects: big } });
};

test('쉬는 직원은 방이 줄면 방 안쪽 점에서 출발한다', () => {
  const h = setup();
  flush(0); flush(1e6); // 처음 자리에 닿아 쉬는 중
  h.rerender({ room: 'b', p: [2, 22], rects: small });
  expect(roomAt(small, h.result.current.pos)).toBe('a');
});
test('걷는 중이면 줄어도 당기지 않는다', () => {
  const h = setup();
  flush(0); flush(1e6);
  h.rerender({ room: 'a', p: [1, 1], rects: big }); // 걷기 시작
  h.rerender({ room: 'b', p: [2, 22], rects: small });
  expect(h.result.current.pos).toEqual([8, 8]);
});
