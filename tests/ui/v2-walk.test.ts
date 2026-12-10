import { test, expect } from 'vitest';
import { walkPath, retarget } from '../../src/ui/useWalk';
import { layoutRooms, DEFAULT_ROOMS } from '../../src/domain/rooms';

const { rects, corridor } = layoutRooms(DEFAULT_ROOMS), mid = corridor.y + corridor.h / 2;

test('방이 바뀌면 복도를 지나는 길이 나온다', () => {
  const pts = walkPath('ceo', 'teamA', rects, mid, [5, 12]);
  expect(pts.some(([, y]) => y === mid)).toBe(true);
  expect(pts.at(-1)).toEqual([5, 12]);
});
test('같은 방이면 곧장 간다', () => {
  expect(walkPath('teamA', 'teamA', rects, mid, [5, 12])).toEqual([[5, 12]]);
});
test('걷는 도중 자리만 바뀌면 복도 지점은 두고 마지막만 바꾼다', () => {
  const pts = walkPath('ceo', 'teamA', rects, mid, [5, 12]);
  const next = retarget(pts, [7, 13]);
  expect(next.slice(0, -1)).toEqual(pts.slice(0, -1));
  expect(next.at(-1)).toEqual([7, 13]);
});
