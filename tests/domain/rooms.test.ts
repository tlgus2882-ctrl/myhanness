import { expect, test } from 'vitest';
import { DEFAULT_ROOMS, clampIn, layoutRooms, removeRooms, resizeRoom, route, seatIn, workRooms } from '../../src/domain/rooms';

test('기본 방에 창고가 없고 대표실·결재함은 고정', () => {
  expect(DEFAULT_ROOMS.map(r => r.kind)).not.toContain('warehouse');
  expect(DEFAULT_ROOMS.filter(r => r.fixed).map(r => r.id)).toEqual(['ceo', 'inbox']);
});
test('위 줄 방의 아랫변은 모두 복도 바로 위에 맞춘다', () => {
  const rooms = DEFAULT_ROOMS.map(r => r.id === 'review' ? resizeRoom(r, { h: 9 }) : r);
  const { rects, corridor } = layoutRooms(rooms);
  for (const r of rooms.filter(r => r.row === 0)) expect(rects[r.id].y + rects[r.id].h).toBe(1 + 9);
  expect(corridor.y).toBeGreaterThan(1 + 9);
});
test('방 크기는 가로 4~20, 세로 4~10으로 자른다', () => {
  expect(resizeRoom(DEFAULT_ROOMS[1], { w: 99, h: 1 })).toMatchObject({ w: 20, h: 4 });
});
test('고정 방은 지울 수 없다', () => expect(() => removeRooms(DEFAULT_ROOMS, ['ceo'], {}, {})).toThrow());
test('직원이 있는 방은 갈 방을 정해야 지운다', () => {
  expect(() => removeRooms(DEFAULT_ROOMS, ['review'], { r1: 'review' }, {})).toThrow(/r1/);
  expect(removeRooms(DEFAULT_ROOMS, ['review'], { r1: 'review' }, { r1: 'teamA' }).map(r => r.id)).not.toContain('review');
});
test('일하는 방을 모두 지우면 거부한다', () => {
  const all = workRooms(DEFAULT_ROOMS).map(r => r.id);
  expect(() => removeRooms(DEFAULT_ROOMS, all, { a: 'advice' }, { a: 'advice' })).toThrow(/남지 않아요/);
});
test('다른 방으로 가는 길은 복도를 지난다', () => {
  const { rects, corridor } = layoutRooms(DEFAULT_ROOMS), mid = corridor.y + corridor.h / 2;
  const path = route(rects.advice, rects.teamA, mid, [20, 15]);
  expect(path.some(([, y]) => y === mid)).toBe(true);
  expect(path.at(-1)).toEqual([20, 15]);
});
test('자리와 끌어 놓은 점은 방 안에 있다', () => {
  const r = layoutRooms(DEFAULT_ROOMS).rects.server;
  for (const p of [seatIn(r, 7), clampIn(r, [-5, 999])]) {
    expect(p[0]).toBeGreaterThanOrEqual(r.x); expect(p[0]).toBeLessThanOrEqual(r.x + r.w);
    expect(p[1]).toBeGreaterThanOrEqual(r.y); expect(p[1]).toBeLessThanOrEqual(r.y + r.h);
  }
});
